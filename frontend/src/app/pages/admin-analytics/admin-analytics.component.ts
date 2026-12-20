import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminNavbarComponent } from '../../components/admin-navbar/admin-navbar.component';
import { AnalyticsService } from '../../services/analytics.service';
import {
  AnalyticsGroup,
  AnalyticsPoint,
  AnalyticsPreset,
  AnalyticsResponse,
  TopDish
} from '../../models/analytics.model';

interface ChartPoint {
  x: number;
  y: number;
  label: string;
  sales: number;
  orders: number;
}

interface OrderBar extends ChartPoint {
  barX: number;
  barY: number;
  barWidth: number;
  barHeight: number;
}

const CHART_WIDTH = 640;
const CHART_HEIGHT = 220;
const PAD_X = 34;
const PAD_TOP = 16;
const PAD_BOTTOM = 32;

@Component({
  selector: 'app-admin-analytics',
  standalone: true,
  imports: [CommonModule, FormsModule, AdminNavbarComponent],
  templateUrl: './admin-analytics.component.html',
  styleUrl: './admin-analytics.component.scss'
})
export class AdminAnalyticsComponent implements OnInit {
  private readonly analyticsService = inject(AnalyticsService);

  readonly presets: { value: AnalyticsPreset; label: string }[] = [
    { value: 'today', label: 'Today' },
    { value: '7d', label: '7 days' },
    { value: '30d', label: '30 days' },
    { value: '90d', label: '90 days' },
    { value: 'custom', label: 'Custom' }
  ];
  readonly groups: { value: AnalyticsGroup; label: string }[] = [
    { value: 'day', label: 'Daily' },
    { value: 'week', label: 'Weekly' },
    { value: 'month', label: 'Monthly' }
  ];
  readonly gridLines = [0, 1, 2, 3];
  readonly chartWidth = CHART_WIDTH;
  readonly chartHeight = CHART_HEIGHT;
  readonly padX = PAD_X;
  readonly baseline = CHART_HEIGHT - PAD_BOTTOM;

  preset: AnalyticsPreset = '7d';
  group: AnalyticsGroup = 'day';
  from = '';
  to = '';
  data: AnalyticsResponse | null = null;
  loading = true;
  error = '';

  ngOnInit(): void {
    this.to = this.toInputDate(new Date());
    this.from = this.toInputDate(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));
    this.load();
  }

  load(): void {
    if (this.preset === 'custom' && (!this.from || !this.to || this.from > this.to)) {
      this.error = 'Choose a valid start and end date.';
      return;
    }

    this.loading = true;
    this.error = '';
    this.analyticsService
      .getAnalytics({ preset: this.preset, group: this.group, from: this.from, to: this.to })
      .subscribe({
        next: (data) => {
          this.data = data;
          this.loading = false;
        },
        error: () => {
          this.error = 'Unable to load sales analytics. Please try again.';
          this.loading = false;
        }
      });
  }

  selectPreset(preset: AnalyticsPreset): void {
    if (this.preset === preset) return;
    this.preset = preset;
    this.load();
  }

  selectGroup(group: AnalyticsGroup): void {
    if (this.group === group) return;
    this.group = group;
    this.load();
  }

  onCustomDateChange(): void {
    if (this.preset === 'custom') this.load();
  }

  get points(): AnalyticsPoint[] {
    return this.data?.points || [];
  }

  get maxSales(): number {
    return Math.max(1, ...this.points.map((point) => point.sales));
  }

  get maxOrders(): number {
    return Math.max(1, ...this.points.map((point) => point.orders));
  }

  get maxDishQuantity(): number {
    return Math.max(1, ...(this.data?.topDishes || []).map((dish) => dish.quantity));
  }

  get chartPoints(): ChartPoint[] {
    const count = this.points.length;
    if (!count) return [];
    const plotWidth = CHART_WIDTH - PAD_X * 2;
    const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
    const step = count > 1 ? plotWidth / (count - 1) : 0;

    return this.points.map((point, index) => ({
      x: Math.round((count > 1 ? PAD_X + index * step : CHART_WIDTH / 2) * 100) / 100,
      y: Math.round((PAD_TOP + plotHeight * (1 - point.sales / this.maxSales)) * 100) / 100,
      label: point.label,
      sales: point.sales,
      orders: point.orders
    }));
  }

  get linePointsString(): string {
    return this.chartPoints.map((point) => `${point.x},${point.y}`).join(' ');
  }

  get areaPath(): string {
    const points = this.chartPoints;
    if (!points.length) return '';
    const first = points[0];
    const last = points[points.length - 1];
    const line = points.map((point) => `L ${point.x} ${point.y}`).join(' ');
    return `M ${first.x} ${this.baseline} ${line} L ${last.x} ${this.baseline} Z`;
  }

  get orderBars(): OrderBar[] {
    const count = this.points.length;
    if (!count) return [];
    const slot = (CHART_WIDTH - PAD_X * 2) / count;
    const width = Math.max(4, Math.min(38, slot * 0.55));
    const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

    return this.chartPoints.map((point, index) => {
      const height = Math.max(point.orders ? 3 : 0, plotHeight * (point.orders / this.maxOrders));
      return {
        ...point,
        barX: Math.round((PAD_X + slot * index + (slot - width) / 2) * 100) / 100,
        barY: Math.round((this.baseline - height) * 100) / 100,
        barWidth: Math.round(width * 100) / 100,
        barHeight: Math.round(height * 100) / 100
      };
    });
  }

  get showAllLabels(): boolean {
    return this.points.length <= 8;
  }

  get showAllDots(): boolean {
    return this.points.length <= 35;
  }

  gridY(index: number): number {
    const plotHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
    return PAD_TOP + (plotHeight / 3) * index;
  }

  gridValue(index: number): number {
    return this.maxSales * (1 - index / 3);
  }

  dishWidth(dish: TopDish): number {
    return Math.round((dish.quantity / this.maxDishQuantity) * 100);
  }

  compact(value: number): string {
    if (value >= 100000) return `${(value / 100000).toFixed(1).replace(/\.0$/, '')}L`;
    if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    return `${value}`;
  }

  rangeLabel(): string {
    if (!this.data) return 'Loading range...';
    const groupLabel = this.group === 'day' ? 'day' : this.group === 'week' ? 'week' : 'month';
    return `${this.points.length} ${groupLabel}${this.points.length === 1 ? '' : 's'} in view`;
  }

  trackByKey(_: number, point: AnalyticsPoint): string {
    return point.key;
  }

  trackByDish(_: number, dish: TopDish): string {
    return `${dish.menuItem}-${dish.name}`;
  }

  private toInputDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
