import React from 'react';
import { formatBDT } from '../lib/bdData';

interface MonthlyPoint {
  month: string;
  revenue: number;
  orders: number;
}

interface StatusPoint {
  status: string;
  count: number;
}

interface TopProductPoint {
  product_id: number;
  product_name: string;
  units_sold: number;
  revenue: number;
}

interface GrowthPoint {
  month: string;
  count: number;
}

export const RevenueAreaChart: React.FC<{ data: MonthlyPoint[] }> = ({ data }) => {
  const points = data.length > 0 ? data : [{ month: '2026-11', revenue: 0, orders: 0 }];
  const maxVal = Math.max(1000, ...points.map((d) => Number(d.revenue)));
  const width = 520;
  const height = 180;
  const padX = 28;
  const padY = 20;

  const coords = points.map((d, i) => {
    const x = points.length === 1 ? width / 2 : padX + (i / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - (Number(d.revenue) / maxVal) * (height - padY * 2);
    return { x, y, ...d };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`;

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-48 overflow-visible">
        <defs>
          <linearGradient id="shokhRevGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#006A4E" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#006A4E" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="currentColor" className="text-[#DFE4DF] dark:text-[#1A352C]" />
        <path d={areaPath} fill="url(#shokhRevGrad)" />
        <path d={linePath} fill="none" stroke="#006A4E" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        {coords.map((c) => (
          <g key={c.month}>
            <circle cx={c.x} cy={c.y} r="4.5" fill="#C8102E" stroke="#FFFFFF" strokeWidth="1.5" />
            <title>{`${c.month}: ${formatBDT(Number(c.revenue))} (${c.orders} orders)`}</title>
          </g>
        ))}
      </svg>
      <div className="flex justify-between text-[11px] font-mono-num text-[#5A6C64] dark:text-[#90A69B] px-2">
        {points.map((p) => (
          <span key={p.month}>{p.month}</span>
        ))}
      </div>
    </div>
  );
};

export const MonthlySalesBarChart: React.FC<{ data: MonthlyPoint[] }> = ({ data }) => {
  const points = data.length > 0 ? data : [{ month: '2026-11', revenue: 0, orders: 0 }];
  const maxOrders = Math.max(1, ...points.map((d) => Number(d.orders)));

  return (
    <div className="h-52 flex items-end justify-between gap-3 pt-6 pb-2 px-2">
      {points.map((p) => {
        const pct = Math.max(8, Math.round((Number(p.orders) / maxOrders) * 100));
        return (
          <div key={p.month} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
            <span className="text-[11px] font-mono-num text-[#5A6C64] dark:text-[#90A69B]">{p.orders}</span>
            <div className="w-full max-w-[36px] bg-[#EFECE4] dark:bg-[#132C24] rounded-t-md h-full flex items-end overflow-hidden">
              <div
                style={{ height: `${pct}%` }}
                className="w-full bg-[#006A4E] dark:bg-[#008B66] group-hover:bg-[#C8102E] transition-colors rounded-t-md"
                title={`${p.month}: ${p.orders} orders · ${formatBDT(Number(p.revenue))}`}
              />
            </div>
            <span className="text-[10px] font-mono-num text-[#5A6C64] dark:text-[#90A69B]">{p.month.slice(5)}</span>
          </div>
        );
      })}
    </div>
  );
};

export const OrderStatusChart: React.FC<{ data: StatusPoint[] }> = ({ data }) => {
  const total = Math.max(1, data.reduce((s, d) => s + Number(d.count), 0));
  return (
    <div className="space-y-3">
      {data.length === 0 ? (
        <p className="text-xs text-[#5A6C64]">No orders recorded yet.</p>
      ) : (
        data.map((row) => {
          const pct = Math.round((Number(row.count) / total) * 100);
          return (
            <div key={row.status} className="space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="font-medium text-[#10201A] dark:text-[#DCE5DF]">{row.status}</span>
                <span className="font-mono-num text-[#5A6C64] dark:text-[#90A69B]">
                  {row.count} ({pct}%)
                </span>
              </div>
              <div className="h-2 bg-[#EFECE4] dark:bg-[#132C24] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    row.status === 'Cancelled' ? 'bg-[#C8102E]' : row.status === 'Delivered' ? 'bg-[#006A4E]' : 'bg-[#C8922A]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};

export const ProductPerformanceChart: React.FC<{ data: TopProductPoint[] }> = ({ data }) => {
  const maxRev = Math.max(1, ...data.map((d) => Number(d.revenue)));
  return (
    <div className="space-y-3">
      {data.length === 0 ? (
        <p className="text-xs text-[#5A6C64]">No product sales yet.</p>
      ) : (
        data.map((item) => {
          const pct = Math.round((Number(item.revenue) / maxRev) * 100);
          return (
            <div key={item.product_id} className="space-y-1 text-xs">
              <div className="flex justify-between gap-2">
                <span className="font-medium text-[#10201A] dark:text-[#DCE5DF] truncate">{item.product_name}</span>
                <span className="font-mono-num text-[#5A6C64] dark:text-[#90A69B] shrink-0">
                  {item.units_sold} sold · {formatBDT(Number(item.revenue))}
                </span>
              </div>
              <div className="h-2 bg-[#EFECE4] dark:bg-[#132C24] rounded-full overflow-hidden">
                <div className="h-full bg-[#006A4E] dark:bg-[#C8922A] rounded-full" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};

export const CustomerGrowthChart: React.FC<{ data: GrowthPoint[] }> = ({ data }) => {
  const points = data.length > 0 ? data : [{ month: '2026-11', count: 0 }];
  const maxCount = Math.max(1, ...points.map((d) => Number(d.count)));

  return (
    <div className="h-44 flex items-end gap-3 pt-4 pb-1 px-2">
      {points.map((p) => {
        const pct = Math.max(12, Math.round((Number(p.count) / maxCount) * 100));
        return (
          <div key={p.month} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
            <span className="text-[11px] font-mono-num text-[#5A6C64] dark:text-[#90A69B]">{p.count}</span>
            <div className="w-full max-w-[32px] bg-[#EFECE4] dark:bg-[#132C24] rounded-t h-full flex items-end overflow-hidden">
              <div className="w-full bg-[#C8102E] rounded-t" style={{ height: `${pct}%` }} />
            </div>
            <span className="text-[10px] font-mono-num text-[#5A6C64] dark:text-[#90A69B]">{p.month.slice(5)}</span>
          </div>
        );
      })}
    </div>
  );
};
