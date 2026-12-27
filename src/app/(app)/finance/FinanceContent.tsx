'use client'

import { JotformEmbed } from '@/components/finance/JotformEmbed'
import { PageHeader, PageSection } from '@/components/layout/page-header'
import { ListRow, RowList } from '@/components/ui/list-row'
import { FINANCE_DEPARTMENT, FINANCE_FORM_ID, FINANCE_SECTIONS } from '@/data/finance'

/**
 * Finance: the request form first, in the page, then the links.
 *
 * The form is long, so a short list at the top jumps to the parts below it.
 */
export function FinanceContent() {
  return (
    <div className="px-5 py-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-3xl space-y-10">
        <div className="space-y-4">
          <PageHeader title="Finance" />
          <dl className="space-y-1 text-muted-foreground">
            <div className="flex gap-2">
              <dt>CFO:</dt>
              <dd className="text-foreground">{FINANCE_DEPARTMENT.cfo}</dd>
            </div>
            <div className="flex gap-2">
              <dt>National Shura Rep:</dt>
              <dd className="text-foreground">{FINANCE_DEPARTMENT.nationalShuraRep}</dd>
            </div>
          </dl>
          <nav aria-label="On this page" className="flex flex-wrap gap-x-5 gap-y-1">
            {FINANCE_SECTIONS.map((section) => (
              <a
                key={section.id}
                href={`#${section.id}`}
                className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {section.name}
              </a>
            ))}
          </nav>
        </div>

        <PageSection title="Make a request" description="Reimbursements, payments and budget requests.">
          <div className="border">
            <JotformEmbed formId={FINANCE_FORM_ID} title="YM Finance Requests Form" />
          </div>
        </PageSection>

        {FINANCE_SECTIONS.map((section) => (
          // scroll-mt keeps the title clear of the top edge after a jump.
          <section key={section.id} id={section.id} className="scroll-mt-6 space-y-3">
            <h2 className="text-xl font-semibold tracking-tight">{section.name}</h2>
            <RowList>
              {section.items.map((item) => (
                <ListRow key={item.url} title={item.title} detail={item.description} href={item.url} newTab />
              ))}
            </RowList>
          </section>
        ))}
      </div>
    </div>
  )
}
