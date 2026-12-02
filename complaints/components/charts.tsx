"use client";

import { useState } from "react";

export interface Slice {
  label: string;
  value: number;
  color: string;
}

export function Donut({ data, size = 170, thickness = 22, center }: { data: Slice[]; size?: number; thickness?: number; center?: { big: string; small: string } }) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="row" style={{ gap: 22, alignItems: "center" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Breakdown chart">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line-soft)" strokeWidth={thickness} />
        {total > 0 &&
          data
            .filter((d) => d.value > 0)
            .map((d) => {
              const length = (d.value / total) * circumference;
              const el = (
                <circle
                  key={d.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={d.color}
                  strokeWidth={thickness}
                  strokeDasharray={`${Math.max(0, length - 2)} ${circumference}`}
                  strokeDashoffset={-offset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                  strokeLinecap="butt"
                >
                  <title>{`${d.label}: ${d.value}`}</title>
                </circle>
              );
              offset += length;
              return el;
            })}
        {center && (
          <>
            <text x="50%" y="48%" textAnchor="middle" fontSize="26" fontWeight="800" fill="var(--ink)">
              {center.big}
            </text>
            <text x="50%" y="62%" textAnchor="middle" fontSize="11.5" fill="var(--muted)">
              {center.small}
            </text>
          </>
        )}
      </svg>
      <div className="stack sm" style={{ minWidth: 150 }}>
        {data.map((d) => (
          <div key={d.label} className="row" style={{ gap: 8, fontSize: 13 }}>
            <i style={{ width: 10, height: 10, borderRadius: 3, background: d.color, display: "inline-block" }} />
            <span style={{ flex: 1 }}>{d.label}</span>
            <b style={{ color: "var(--ink)" }}>{d.value}</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HBars({ rows, max, suffix = "" }: { rows: { name: string; value: number; sub?: string }[]; max?: number; suffix?: string }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="muted">No data yet</p>;
  return (
    <div>
      {rows.map((row) => (
        <div className="hbar" key={row.name} title={row.sub}>
          <span className="name">{row.name}</span>
          <span className="bar">
            <i style={{ width: `${Math.max(2, (row.value / top) * 100)}%` }} />
          </span>
          <span className="val">
            {row.value}
            {suffix}
          </span>
        </div>
      ))}
    </div>
  );
}

export function FlowChart({ data, height = 230 }: { data: { date: string; created: number; resolved: number }[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const width = 760;
  const pad = { l: 34, r: 10, t: 14, b: 26 };
  const max = Math.max(3, ...data.map((d) => Math.max(d.created, d.resolved)));
  const x = (i: number) => pad.l + (data.length <= 1 ? 0 : (i / (data.length - 1)) * (width - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - v / max) * (height - pad.t - pad.b);
  const line = (key: "created" | "resolved") => data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d[key]).toFixed(1)}`).join(" ");
  const area = (key: "created" | "resolved") => `${line(key)} L${x(data.length - 1).toFixed(1)},${y(0)} L${x(0).toFixed(1)},${y(0)} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));
  const labelEvery = Math.max(1, Math.ceil(data.length / 8));
  const h = hover !== null ? data[hover] : null;
  return (
    <div style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label="Complaints received and resolved per day" onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="gC" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--blue)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--blue)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="gR" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--green)" stopOpacity="0.3" />
            <stop offset="100%" stopColor="var(--green)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={y(t)} y2={y(t)} stroke="var(--line-soft)" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="10.5" fill="var(--muted)">
              {t}
            </text>
          </g>
        ))}
        {data.length > 1 && (
          <>
            <path d={area("created")} fill="url(#gC)" />
            <path d={area("resolved")} fill="url(#gR)" />
            <path d={line("created")} fill="none" stroke="var(--blue)" strokeWidth="2.4" strokeLinejoin="round" />
            <path d={line("resolved")} fill="none" stroke="var(--green)" strokeWidth="2.4" strokeLinejoin="round" />
          </>
        )}
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={d.date} x={x(i)} y={height - 7} textAnchor="middle" fontSize="10.5" fill="var(--muted)">
              {d.date.slice(5).replace("-", "/")}
            </text>
          ) : null,
        )}
        {data.map((d, i) => (
          <rect key={`h${d.date}`} x={x(i) - (width - pad.l - pad.r) / data.length / 2} y={0} width={(width - pad.l - pad.r) / Math.max(1, data.length)} height={height} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
        {h && hover !== null && (
          <>
            <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={height - pad.b} stroke="var(--muted)" strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(h.created)} r="4.5" fill="var(--blue)" />
            <circle cx={x(hover)} cy={y(h.resolved)} r="4.5" fill="var(--green)" />
          </>
        )}
      </svg>
      {h && hover !== null && (
        <div
          style={{
            position: "absolute",
            top: 6,
            left: `min(${(x(hover) / width) * 100}%, calc(100% - 150px))`,
            background: "var(--navy)",
            color: "#fff",
            borderRadius: 10,
            padding: "6px 10px",
            fontSize: 12,
            pointerEvents: "none",
            boxShadow: "var(--shadow-lg)",
          }}
        >
          <b>{h.date}</b>
          <div>Received {h.created}</div>
          <div>Resolved {h.resolved}</div>
        </div>
      )}
      <div className="legend" style={{ marginTop: 6 }}>
        <span>
          <i style={{ background: "var(--blue)" }} />
          Received
        </span>
        <span>
          <i style={{ background: "var(--green)" }} />
          Resolved
        </span>
      </div>
    </div>
  );
}

export function Columns({ data, height = 150, color = "var(--navy-3)" }: { data: { label: string; value: number }[]; height?: number; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "flex-end", height: height + 34 }}>
      {data.map((d) => (
        <div key={d.label} style={{ flex: 1, textAlign: "center", fontSize: 11.5, color: "var(--muted)" }} title={`${d.label}: ${d.value}`}>
          <div style={{ fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>{d.value}</div>
          <div
            style={{
              height: Math.max(3, (d.value / max) * height),
              background: color,
              borderRadius: "8px 8px 3px 3px",
              transformOrigin: "bottom",
              animation: "growy 0.6s both",
              opacity: d.value === 0 ? 0.25 : 1,
            }}
          />
          <div style={{ marginTop: 6 }}>{d.label}</div>
        </div>
      ))}
    </div>
  );
}

export function Ring({ value, label, color = "var(--green)", size = 96 }: { value: number | null; label: string; color?: string; size?: number }) {
  const r = (size - 14) / 2;
  const c = 2 * Math.PI * r;
  const pct = value ?? 0;
  return (
    <div style={{ textAlign: "center" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-soft)" strokeWidth="9" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(pct / 100) * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text x="50%" y="54%" textAnchor="middle" fontSize="19" fontWeight="800" fill="var(--ink)">
          {value === null ? "-" : `${value}%`}
        </text>
      </svg>
      <div className="muted sm" style={{ marginTop: 2, fontWeight: 600 }}>
        {label}
      </div>
    </div>
  );
}

export function Heat({ cells }: { cells: { label: string; value: number }[] }) {
  const max = Math.max(1, ...cells.map((c) => c.value));
  return (
    <div className="heat" style={{ gridTemplateColumns: `repeat(${cells.length}, 1fr)` }}>
      {cells.map((c) => (
        <div key={c.label} style={{ textAlign: "center" }}>
          <div className="cell" style={{ background: `color-mix(in srgb, var(--gold) ${Math.round((c.value / max) * 85) + 6}%, var(--line-soft))` }} title={`${c.label}: ${c.value}`}>
            {c.value}
          </div>
          <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
            {c.label}
          </div>
        </div>
      ))}
    </div>
  );
}
