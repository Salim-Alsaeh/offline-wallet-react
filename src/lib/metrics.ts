import {
  Counter,
  Gauge,
  Histogram,
  Registry,
  collectDefaultMetrics
} from "prom-client"

const globalForMetrics = globalThis as unknown as {
  metricsRegistry?: Registry
  counters?: Record<string, Counter<string>>
  gauges?: Record<string, Gauge<string>>
  histograms?: Record<string, Histogram<string>>
}

const registry = globalForMetrics.metricsRegistry ?? new Registry()
if (!globalForMetrics.metricsRegistry) {
  collectDefaultMetrics({ register: registry })
}

globalForMetrics.metricsRegistry = registry

const counters = globalForMetrics.counters ?? {
  overspend_attempts_total: new Counter({
    name: "overspend_attempts_total",
    help: "Attempts that would overspend or double-spend tokens"
  }),
  receipts_submitted_total: new Counter({
    name: "receipts_submitted_total",
    help: "Total receipts submitted via sync"
  }),
  receipts_accepted_total: new Counter({
    name: "receipts_accepted_total",
    help: "Total receipts accepted"
  }),
  receipts_rejected_duplicates_total: new Counter({
    name: "receipts_rejected_duplicates_total",
    help: "Total receipts rejected as duplicates"
  }),
  receipts_rejected_invalid_total: new Counter({
    name: "receipts_rejected_invalid_total",
    help: "Total receipts rejected due to invalid semantics"
  })
}

const gauges = globalForMetrics.gauges ?? {
  reconciliation_backlog: new Gauge({
    name: "reconciliation_backlog",
    help: "Client-side unsynced backlog size"
  })
}

const histograms = globalForMetrics.histograms ?? {
  reconciliation_duration_seconds: new Histogram({
    name: "reconciliation_duration_seconds",
    help: "End-to-end reconciliation duration per sync request",
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 5]
  }),
  sync_batch_size: new Histogram({
    name: "sync_batch_size",
    help: "Batch size per sync request",
    buckets: [1, 2, 5, 10, 25, 50, 100, 250]
  })
}

if (!globalForMetrics.counters) {
  Object.values(counters).forEach((metric) => registry.registerMetric(metric))
  Object.values(gauges).forEach((metric) => registry.registerMetric(metric))
  Object.values(histograms).forEach((metric) => registry.registerMetric(metric))
}

globalForMetrics.counters = counters
globalForMetrics.gauges = gauges
globalForMetrics.histograms = histograms

export { registry, counters, gauges, histograms }
