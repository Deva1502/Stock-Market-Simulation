import React from "react";

interface SparklineProps {
  values: number[];
  positive: boolean;
  width?: number;
  height?: number;
}

const Sparkline: React.FC<SparklineProps> = ({ values, positive, width = 96, height = 28 }) => {
  const stroke = positive ? "#00c896" : "#ff5b6e";
  if (values.length < 2) {
    return (
      <svg width={width} height={height}>
        <line x1={0} y1={height / 2} x2={width} y2={height / 2} stroke={stroke} strokeOpacity={0.4} strokeWidth={1.5} />
      </svg>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const pad = 3;

  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * width;
      const y = height - pad - ((v - min) / range) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} style={{ display: "block" }}>
      <polyline fill="none" stroke={stroke} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" points={points} />
    </svg>
  );
};

export default Sparkline;
