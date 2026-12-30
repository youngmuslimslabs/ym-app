import { SimpleLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs'
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http'
import { resourceFromAttributes } from '@opentelemetry/resources'

export const exporter = new OTLPLogExporter({
  url: new URL('/i/v1/logs', process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com').href,
  timeoutMillis: 1500,
  headers: {
    Authorization: `Bearer ${process.env.NEXT_PUBLIC_POSTHOG_KEY ?? ''}`,
    'Content-Type': 'application/json',
  },
})

export const loggerProvider = new LoggerProvider({
  resource: resourceFromAttributes({
    'service.name': 'ym-app',
    'deployment.environment.name': process.env.CONTEXT ?? process.env.NODE_ENV,
    ...(process.env.COMMIT_REF && { 'service.version': process.env.COMMIT_REF }),
  }),
  processors: [new SimpleLogRecordProcessor(exporter)],
})
