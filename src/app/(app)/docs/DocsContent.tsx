'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'

import { PageHeader, PageSection } from '@/components/layout/page-header'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { ListRow, RowList } from '@/components/ui/list-row'
import { StateMessage } from '@/components/ui/state-message'
import type { DocCategory, DocLink as DocLinkData } from '@/data/docs'

interface DocsContentProps {
  resources: DocLinkData[]
  categories: DocCategory[]
}

interface SearchHit extends DocLinkData {
  /** The group the document is in, shown as the second line. */
  group: string
}

/** All words of the search must be in the title. Case does not matter. */
function matches(title: string, words: string[]): boolean {
  const lower = title.toLowerCase()
  return words.every((word) => lower.includes(word))
}

export function DocsContent({ resources, categories }: DocsContentProps) {
  const [query, setQuery] = useState('')

  const words = useMemo(() => query.toLowerCase().split(/\s+/).filter(Boolean), [query])
  const searching = words.length > 0

  const hits = useMemo<SearchHit[]>(() => {
    if (!searching) return []
    return [
      ...resources.map((doc) => ({ ...doc, group: 'Resources' })),
      ...categories.flatMap((category) => category.docs.map((doc) => ({ ...doc, group: category.name }))),
    ].filter((doc) => matches(doc.title, words))
  }, [searching, words, resources, categories])

  return (
    <div className="px-5 py-6 md:px-8 md:py-10">
      <div className="mx-auto max-w-3xl space-y-8">
        <PageHeader title="Docs" />

        <div className="relative">
          <Icon
            icon={Search}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search document titles"
            aria-label="Search document titles"
            className="pl-11"
          />
        </div>

        {searching ? (
          <section aria-label="Search results" className="space-y-3">
            {/* Tell screen readers the count when the results change. */}
            <p role="status" className="text-sm text-muted-foreground">
              {hits.length === 1 ? '1 document' : `${hits.length} documents`}
            </p>
            {hits.length > 0 ? (
              <RowList>
                {hits.map((doc) => (
                  <ListRow key={`${doc.group}-${doc.url}`} title={doc.title} detail={doc.group} href={doc.url} />
                ))}
              </RowList>
            ) : (
              <StateMessage title="No document has this in its title">
                <p>The search looks at titles only, not at the text of a document. Try a shorter word.</p>
                <Button variant="outline" className="mt-4" onClick={() => setQuery('')}>
                  Clear the search
                </Button>
              </StateMessage>
            )}
          </section>
        ) : (
          <>
            <PageSection title="Resources">
              <RowList>
                {resources.map((doc) => (
                  <ListRow key={doc.url} title={doc.title} href={doc.url} />
                ))}
              </RowList>
            </PageSection>

            <PageSection title="Procedures" description="Each document opens in Google Docs.">
              <Accordion type="multiple" className="w-full border-t">
                {categories.map((category) => (
                  <AccordionItem key={category.name} value={category.name}>
                    <AccordionTrigger className="min-h-14 px-1 text-left text-base font-semibold hover:no-underline">
                      <span className="flex-1">{category.name}</span>
                      <span className="mr-3 text-sm font-normal text-muted-foreground">
                        <span className="sr-only">, </span>
                        {category.docs.length}
                        <span className="sr-only">{category.docs.length === 1 ? ' document' : ' documents'}</span>
                      </span>
                    </AccordionTrigger>
                    <AccordionContent className="pb-0">
                      <RowList className="border-b-0 pl-4">
                        {category.docs.map((doc) => (
                          <ListRow key={doc.url} title={doc.title} href={doc.url} className="font-normal" />
                        ))}
                      </RowList>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </PageSection>
          </>
        )}
      </div>
    </div>
  )
}
