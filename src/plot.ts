import { language } from "./i18n";
import { tr } from "./i18n";
import { init, use, type ECharts } from "echarts/core";
import { BarChart, LineChart, PieChart, ScatterChart } from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
  TitleComponent,
  LegendComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { type ChartData, type Kind, value, num } from "./chart-data";
use([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  GridComponent,
  TooltipComponent,
  DataZoomComponent,
  TitleComponent,
  CanvasRenderer,
  LegendComponent,
]);

const colors = [
  "#327d77",
  "#dd7447",
  "#7270b9",
  "#ca9a39",
  "#437bb2",
  "#bf6277",
  "#7a933d",
  "#915d47",
  "#5b9ca9",
  "#ae6fa4",
  "#657185",
  "#b37c51",
];
const fmt = (n: number) =>
  Math.abs(n) >= 10000
    ? n.toLocaleString(language, {
        notation: "compact",
        maximumFractionDigits: 1,
      })
    : num(n);
const font = '"Manrope Variable", system-ui, sans-serif';
const label = { color: "#746f67", fontSize: 11, fontFamily: font };
const gridLines = { lineStyle: { color: "#eae8e1", type: "dashed" } };
const plain = (v: unknown) => String(v).replace(/[{}]/g, "").slice(0, 100);
export function create(node: HTMLElement) {
  const chart = init(node, undefined, {
    renderer: "canvas",
    devicePixelRatio: Math.max(2, window.devicePixelRatio),
  });
  return chart;
}
export function draw(
  chart: ECharts,
  d: ChartData,
  kind: Kind,
  quiet: boolean,
  exporting = false,
) {
  const { rows, columns, unit } = d;
  const width = chart.getWidth(),
    small = width < 460;
  const donut = kind === "donut",
    scatter = kind === "scatter",
    bar = kind === "bars" || kind === "stacked";
  const categories = rows.map((r) => String(r[0]));
  const series = columns.slice(1);
  const zoom =
    !exporting &&
    !donut &&
    !scatter &&
    rows.length > (bar ? (small ? 10 : 23) : 70);
  const legend = donut || series.length > 1;
  const titleHeight = exporting ? 58 : 0;
  const legendHeight = legend ? 32 : 0;
  const top = titleHeight + legendHeight + 16;
  const unitLabel = unit || "";
  const chartTitle = exporting
    ? [
        {
          text: d.title,
          subtext: [
            unitLabel,
            d.illustrative ? tr("Illustrative data") : d.source,
          ]
            .filter(Boolean)
            .join(" · "),
          left: 14,
          top: 6,
          textStyle: {
            fontSize: 16,
            color: "#282723",
            fontFamily: font,
            width: width - 40,
            overflow: "truncate",
          },
          subtextStyle: { width: width - 40, overflow: "truncate" },
        },
      ]
    : [];
  const axisLabel = { ...label, hideOverlap: true };
  const n = (val: number) => fmt(val);
  const maxLabel = Math.max(...categories.map((s) => s.length));
  const rotate = !scatter && maxLabel > 10 && rows.length > 3;
  const total = rows.reduce((acc, r) => acc + Number(r[1]), 0);
  const legends = donut ? categories : series;
  const prior = exporting
    ? undefined
    : (
        chart.getOption()?.legend as
          { selected: Record<string, boolean> }[] | undefined
      )?.[0]?.selected;
  const common = {
    animation: !quiet && !exporting,
    animationDuration: 420,
    animationDurationUpdate: 230,
    color: colors,
    backgroundColor: "#fffefa",
    textStyle: { fontFamily: font, color: "#44413b" },
    title: chartTitle,
    legend: {
      show: legend,
      type: "scroll",
      top: titleHeight,
      left: 5,
      right: 5,
      itemWidth: 11,
      itemHeight: 9,
      itemGap: 16,
      icon: "roundRect",
      pageIconSize: 10,
      pageTextStyle: label,
      selected: prior,
      selectedMode: donut ? false : true,
      textStyle: {
        ...label,
        fontSize: 12,
        color: "#514d46",
        width: small ? 86 : 165,
        overflow: "truncate",
      },
      data: legends,
    },
    tooltip: {
      show: !exporting,
      renderMode: "richText",
      trigger: donut || scatter ? "item" : "axis",
      confine: true,
      triggerOn: "mousemove|click",
      borderWidth: 0,
      backgroundColor: "#282824",
      padding: 12,
      textStyle: { fontSize: 12, color: "#fff", fontFamily: font },
      axisPointer: {
        type: bar ? "shadow" : "line",
        shadowStyle: { color: "#7c817314" },
        lineStyle: { color: "#9f9d97" },
      },
      formatter: (input: any) => {
        const items = Array.isArray(input) ? input : [input];
        const row = rows[items[0]?.dataIndex];
        if (!row) return "";
        const clip = (s: unknown) => plain(s).slice(0, small ? 18 : 42);
        if (donut)
          return (
            clip(row[0]) +
            "\n" +
            value(row[1], unit) +
            "  ·  " +
            num(items[0].percent) +
            "%"
          );
        if (scatter)
          return (
            clip(columns[0]) +
            "   " +
            value(row[0]) +
            "\n" +
            clip(items[0].seriesName) +
            "   " +
            value(row[items[0].seriesIndex + 1], unit)
          );
        return [
          clip(row[0]),
          ...items.map(
            (p) =>
              clip(p.seriesName) + "   " + value(row[p.seriesIndex + 1], unit),
          ),
        ].join("\n");
      },
    },
  };
  if (donut) {
    const cy = (chart.getHeight() + titleHeight + legendHeight) / 2;
    const radius = Math.min(
      (chart.getHeight() - top - 10) / 2,
      width * (small ? 0.45 : 0.34),
    );
    chart.setOption(
      {
        ...common,
        title: [
          ...chartTitle,
          {
            text: value(total, unit),
            subtext: "Total",
            left: "center",
            top: cy - 23,
            itemGap: 4,
            textStyle: {
              fontSize: small ? 16 : 19,
              fontWeight: 600,
              width: radius * 1.1,
              overflow: "truncate",
            },
            subtextStyle: label,
          },
        ],
        series: [
          {
            type: "pie",
            radius: [radius * 0.65, radius],
            center: ["50%", cy],
            label: { show: !small, formatter: "{d}%", color: "#56524b" },
            labelLine: { show: !small, length: 9, length2: 7 },
            itemStyle: {
              borderWidth: 3,
              borderColor: "#fffefa",
              borderRadius: 4,
            },
            emphasis: { scaleSize: 4 },
            data: rows.map((r) => ({ name: String(r[0]), value: r[1] })),
          },
        ],
      },
      { notMerge: true },
    );
    return;
  }
  const zoomCount = bar ? (small ? 9 : 20) : rows.length;
  chart.setOption(
    {
      ...common,
      grid: {
        top,
        left: 8,
        right: 14,
        bottom: zoom ? 52 : 10,
        containLabel: true,
      },
      xAxis: {
        type: scatter ? "value" : "category",
        data: scatter ? undefined : categories,
        boundaryGap: bar,
        scale: scatter,
        splitNumber: small ? 3 : 6,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#c8c6bf" } },
        splitLine: { show: false },
        axisLabel: {
          ...axisLabel,
          formatter: scatter ? n : undefined,
          rotate: rotate ? 30 : 0,
          width: small ? 70 : 115,
          overflow: "truncate",
          margin: 12,
        },
      },
      yAxis: {
        type: "value",
        splitNumber: 4,
        axisLine: { show: false },
        axisLabel: {
          ...axisLabel,
          formatter: (v: number) => n(v) + (unit === "%" ? "%" : ""),
          margin: 9,
        },
        splitLine: gridLines,
      },
      dataZoom: zoom
        ? [
            {
              type: "slider",
              height: 18,
              bottom: 4,
              left: 40,
              right: 15,
              showDetail: false,
              brushSelect: false,
              borderColor: "#ebe9e1",
              fillerColor: "#327d7726",
              startValue: 0,
              endValue: zoomCount - 1,
            },
          ]
        : [],
      series: series.map((name, i) => ({
        name,
        type: scatter ? "scatter" : bar ? "bar" : "line",
        data: rows.map((row) => (scatter ? [row[0], row[i + 1]] : row[i + 1])),
        stack: kind === "stacked" ? "total" : undefined,
        symbol: "circle",
        showSymbol: rows.length < 20,
        symbolSize: scatter ? 10 : 7,
        barMaxWidth: 52,
        barGap: "16%",
        barCategoryGap: "32%",
        itemStyle: bar
          ? { borderRadius: kind === "stacked" ? 0 : 4 }
          : undefined,
        lineStyle: { width: 2.8 },
        areaStyle: kind === "area" ? { opacity: 0.16 } : undefined,
        emphasis: { focus: "series" },
      })),
    },
    { notMerge: true },
  );
}
export function png(d: ChartData, kind: Kind) {
  const node = document.createElement("div");
  const chart = init(node, undefined, {
    width: 1100,
    height: 640,
    renderer: "canvas",
  });
  try {
    draw(chart, d, kind, true, true);
    return chart.getDataURL({
      type: "png",
      pixelRatio: 2,
      backgroundColor: "#fffefa",
    });
  } finally {
    chart.dispose();
  }
}
