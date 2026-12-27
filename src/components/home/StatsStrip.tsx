interface Stat {
  label: string
  value: number
}

interface StatsStripProps {
  stats: Stat[]
}

/**
 * The Young Muslims counts on Home. The numbers are the one place on a daily
 * screen that uses the display font.
 */
export function StatsStrip({ stats }: StatsStripProps) {
  return (
    <dl className="grid grid-cols-3 gap-4">
      {stats.map((stat) => (
        <div key={stat.label} className="flex flex-col-reverse justify-end gap-2">
          <dt className="text-sm text-muted-foreground">{stat.label}</dt>
          <dd className="font-display text-[26px] leading-none md:text-[36px]">{stat.value.toLocaleString('en-US')}</dd>
        </div>
      ))}
    </dl>
  )
}
