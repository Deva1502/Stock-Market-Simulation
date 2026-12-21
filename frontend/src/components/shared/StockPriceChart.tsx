import React, { useMemo } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Filler,
  type ChartOptions,
  type ScriptableContext,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { Box, Typography } from "@mui/material";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Filler);

interface StockPriceChartProps {
  labels: string[];
  prices: number[];
  isPositive?: boolean;
  height?: number;
}

const StockPriceChart: React.FC<StockPriceChartProps> = ({
  labels,
  prices,
  isPositive = true,
  height = 320,
}) => {
  const color = isPositive ? "#00c896" : "#ff5b6e";

  const data = useMemo(
    () => ({
      labels,
      datasets: [
        {
          label: "Price",
          data: prices,
          borderColor: color,
          borderWidth: 2.5,
          tension: 0.25,
          pointRadius: prices.length <= 2 ? 4 : 0,
          pointHoverRadius: 5,
          pointHoverBackgroundColor: color,
          fill: true,
          backgroundColor: (context: ScriptableContext<"line">) => {
            const chart = context.chart;
            const { ctx, chartArea } = chart;
            if (!chartArea) return isPositive ? "rgba(0, 200, 150, 0.12)" : "rgba(255, 91, 110, 0.12)";
            const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
            gradient.addColorStop(0, isPositive ? "rgba(0, 200, 150, 0.28)" : "rgba(255, 91, 110, 0.28)");
            gradient.addColorStop(1, "rgba(18, 23, 33, 0)");
            return gradient;
          },
        },
      ],
    }),
    [labels, prices, color, isPositive]
  );

  const options = useMemo<ChartOptions<"line">>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 250 },
      interaction: { mode: "index", intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: "#171f2e",
          titleColor: "#8b97a8",
          bodyColor: "#e6edf3",
          borderColor: "#2a3548",
          borderWidth: 1,
          padding: 10,
          callbacks: {
            label: (ctx) => `$${Number(ctx.parsed.y).toFixed(2)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            color: "#6e7c91",
            maxTicksLimit: 7,
            font: { size: 11 },
          },
        },
        y: {
          position: "right",
          grid: { color: "rgba(139, 151, 168, 0.1)" },
          ticks: {
            color: "#6e7c91",
            font: { size: 11 },
            callback: (val) => `$${Number(val).toFixed(2)}`,
          },
        },
      },
    }),
    []
  );

  if (prices.length === 0) {
    return (
      <Box sx={{ height, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Typography color="text.secondary">Collecting live price ticks...</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ height, width: "100%", position: "relative" }}>
      <Line data={data} options={options} />
    </Box>
  );
};

export default StockPriceChart;
