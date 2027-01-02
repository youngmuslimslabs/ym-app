'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

import { JotformEmbed } from '@/components/finance/JotformEmbed'
import { PageHeader } from '@/components/layout/page-header'
import { Icon } from '@/components/ui/icon'
import { ListRow, RowList } from '@/components/ui/list-row'
import { FINANCE_FORM_ID, FINANCE_SECTIONS } from '@/data/finance'
import { cn } from '@/lib/utils'

/**
 * Finance: the request form, then the links.
 *
 * The form is long, so it starts closed. One tap opens it in the page. It
 * loads only when the member opens it, and it stays loaded after that, so a
 * form that is partly filled in is not lost when the member closes it.
 */
/** The links of this section show with the request form, under "Requests". */
const FORMS_SECTION_ID = 'additional-forms'
const formLinks = FINANCE_SECTIONS.find((section) => section.id === FORMS_SECTION_ID)?.items ?? []
const otherSections = FINANCE_SECTIONS.filter((section) => section.id !== FORMS_SECTION_ID)

export function FinanceContent() {
  const [open, setOpen] = useState(false)
  const [loaded, setLoaded] = useState(false)

  return (
    <div className="px-5 py-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-3xl space-y-10">
        <PageHeader title="Finance" />

        {/* Phone members can reach Fundraising without changing the four-icon bottom bar. */}
        <RowList>
          <ListRow title="Fundraising" detail="Live totals, NeighborNet and subregional rankings" href="/fundraising/" documentNavigation />
        </RowList>

        {/* The request form and the other forms are one group: all are requests. */}
        <section className="space-y-3">
          <h2 className="text-[22px] font-bold leading-tight tracking-tight">Requests</h2>
          <RowList>
            <li>
              <button
                type="button"
                aria-expanded={open}
                aria-controls="finance-form"
                onClick={() => {
                  setOpen((v) => !v)
                  setLoaded(true)
                }}
                className="flex min-h-14 w-full items-center justify-between gap-3 px-1 py-3 text-left transition-colors duration-150 hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span>
                  <span className="block font-semibold">Make a request</span>
                  <span className="block text-sm text-muted-foreground">
                    Reimbursements, payments and budget requests
                  </span>
                </span>
                <Icon
                  icon={ChevronDown}
                  className={cn(
                    'shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
                    open && 'rotate-180',
                  )}
                />
              </button>
              <div id="finance-form" hidden={!open} className="pb-4">
                {loaded && <JotformEmbed formId={FINANCE_FORM_ID} title="YM Finance Requests Form" />}
              </div>
            </li>
            {formLinks.map((item) => (
              <ListRow key={item.url} title={item.title} detail={item.description} href={item.url} newTab />
            ))}
          </RowList>
        </section>

        {otherSections.map((section) => (
          <section key={section.id} className="space-y-3">
            <h2 className="text-[22px] font-bold leading-tight tracking-tight">{section.name}</h2>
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
