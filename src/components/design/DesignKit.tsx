'use client'

import { useState } from 'react'
import { Check, ChevronRight, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { PageHeader, PageSection } from '@/components/layout/page-header'
import { NoAccessState, OfflineState, SessionEndedDialog } from '@/components/layout/screen-states'
import { YMMark, YMWordmark } from '@/components/brand/ym-logo'
import { Icon } from '@/components/ui/icon'
import { Input } from '@/components/ui/input'
import { ListRow, RowList } from '@/components/ui/list-row'
import { StateMessage } from '@/components/ui/state-message'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { SquareAlert } from '@/components/ui/square-alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'

const COLOURS = [
  { name: 'Deep Obsidian', hex: '#171725', use: 'Text, dark headers', className: 'bg-foreground' },
  { name: 'Warm Snow', hex: '#FCFAF8', use: 'Page background', className: 'bg-background border' },
  { name: 'Royal Blue', hex: '#234080', use: 'Primary actions, selection', className: 'bg-primary' },
  { name: 'Jade Foliage', hex: '#397451', use: 'Success', className: 'bg-success' },
  { name: 'Red', hex: '#B3261E', use: 'Destructive actions, errors', className: 'bg-destructive' },
  { name: 'Amber', hex: '#7A4F00', use: 'Warnings', className: 'bg-warning' },
  { name: 'Wash', hex: '', use: 'Hover, quiet fills', className: 'bg-muted border' },
] as const

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 border-b pb-10">
      <h2 className="text-[22px] font-bold leading-tight tracking-tight">{title}</h2>
      {children}
    </section>
  )
}

/**
 * The living reference for the design system: real tokens and real components.
 * It shows no member data. See docs/technical/brand-tokens.md for the rules.
 */
export function DesignKit() {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sessionOpen, setSessionOpen] = useState(false)

  return (
    <div className="mx-auto max-w-2xl space-y-10 px-5 py-8">
      <PageHeader
        title="Design system"
        description="The tokens and shared components of the app. Each example on this page is the real component."
      />

      <Section title="Brand marks">
        <div className="flex flex-wrap items-center gap-8">
          <YMWordmark className="h-6 w-auto" />
          <YMMark label="Young Muslims" className="size-10" />
          <div className="bg-foreground p-4 text-background">
            <YMWordmark className="h-5 w-auto" />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          The Brothers wordmark and mark, from the brand kit. Set the height only. Do not stretch or recolour them.
        </p>
      </Section>

      <Section title="Colours">
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {COLOURS.map((c) => (
            <li key={c.name} className="flex items-center gap-3">
              <span className={`h-12 w-12 shrink-0 ${c.className}`} aria-hidden="true" />
              <span>
                <span className="block font-semibold">
                  {c.name} {c.hex && <span className="font-normal text-muted-foreground">{c.hex}</span>}
                </span>
                <span className="block text-sm text-muted-foreground">{c.use}</span>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Type">
        <p className="text-[28px] font-bold leading-tight tracking-tight">Screen title, Figtree bold 28</p>
        <p className="text-[22px] font-bold leading-tight tracking-tight">Section title, Figtree semibold 20</p>
        <p className="font-semibold">Row title, Figtree semibold 16</p>
        <p>Body text, Figtree 16. The fig has a place in Surah At-Teen.</p>
        <p className="text-sm text-muted-foreground">Detail text, Figtree 14, muted.</p>
        <p className="font-display text-5xl leading-none">128</p>
        <p className="text-sm text-muted-foreground">
          Boldonse is for big numbers, Login, Welcome and success moments only.
        </p>
      </Section>

      <Section title="Buttons">
        <div className="flex flex-wrap gap-3">
          <Button>Save changes</Button>
          <Button variant="outline">Cancel</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="link">Link</Button>
          <Button variant="destructive">
            <Trash2 />
            Remove role
          </Button>
          <Button disabled>Disabled</Button>
          <Button variant="outline" disabled>
            Disabled
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm">Small</Button>
          <Button>Default, 44px</Button>
          <Button size="lg">Large, 54px</Button>
          <Button size="icon" variant="outline" aria-label="Search">
            <Search />
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">One primary button on a screen. A button says what it does.</p>
      </Section>

      <Section title="Fields">
        <div className="space-y-2">
          <Label htmlFor="kit-phone">Phone</Label>
          <Input id="kit-phone" inputMode="tel" placeholder="(713) 555 0142" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="kit-email">Personal email</Label>
          <Input id="kit-email" defaultValue="aisha@" aria-invalid="true" aria-describedby="kit-email-error" />
          <p id="kit-email-error" className="text-sm font-semibold text-destructive">
            Enter an email address with a name, &quot;@&quot; and a domain.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="kit-off">Disabled</Label>
          <Input id="kit-off" disabled defaultValue="aisha.khan@youngmuslims.com" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="kit-degree">Degree</Label>
          <Select>
            <SelectTrigger id="kit-degree">
              <SelectValue placeholder="Choose a degree" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="associate">Associate&apos;s</SelectItem>
              <SelectItem value="bachelor">Bachelor&apos;s</SelectItem>
              <SelectItem value="master">Master&apos;s</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="kit-comment">Comment (optional)</Label>
          <Textarea id="kit-comment" />
        </div>
        <div className="flex items-center gap-3">
          <Checkbox id="kit-mine" defaultChecked />
          <Label htmlFor="kit-mine">Show my sessions only</Label>
        </div>
      </Section>

      <Section title="Tabs">
        <Tabs defaultValue="info">
          <TabsList>
            <TabsTrigger value="info">Info</TabsTrigger>
            <TabsTrigger value="schedule">Schedule</TabsTrigger>
            <TabsTrigger value="attendees">Attendees</TabsTrigger>
          </TabsList>
          <TabsContent value="info">Info content</TabsContent>
          <TabsContent value="schedule">Schedule content</TabsContent>
          <TabsContent value="attendees">Attendees content</TabsContent>
        </Tabs>
      </Section>

      <Section title="Badges and icons">
        <div className="flex flex-wrap gap-2">
          <Badge>Current</Badge>
          <Badge variant="secondary">Secondary</Badge>
          <Badge variant="outline">Outline</Badge>
          <Badge variant="destructive">Error</Badge>
        </div>
        <div className="flex items-center gap-4">
          <Icon icon={Search} size="sm" label="Search, 16" />
          <Icon icon={Search} label="Search, 20" />
          <Icon icon={Search} size="lg" label="Search, 24" />
          <Icon icon={Check} size="lg" className="text-success" label="Done" />
          <Icon icon={ChevronRight} className="text-muted-foreground" label="Open" />
          <Icon icon={SquareAlert} className="text-destructive" label="Alert" />
        </div>
        <p className="text-sm text-muted-foreground">
          Lucide only. Sizes 16, 20, 24. A 2px stroke with square ends. An alert is the mark in a square, and a done
          state is a plain check.
        </p>
      </Section>

      <Section title="Messages">
        <Alert>
          <AlertTitle>Something to know</AlertTitle>
          <AlertDescription>The schedule changed on Friday.</AlertDescription>
        </Alert>
        <Alert variant="destructive">
          <AlertTitle>The save did not work</AlertTitle>
          <AlertDescription>Check your connection, then try again.</AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => toast('Role removed')}>
            Show a message
          </Button>
          <Button variant="outline" onClick={() => toast.error('The save did not work. Try again.')}>
            Show an error
          </Button>
        </div>
      </Section>

      <Section title="Overlays">
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" onClick={() => setDialogOpen(true)}>
            Open a confirm question
          </Button>
          <Button variant="outline" onClick={() => setSheetOpen(true)}>
            Open a sheet
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          A confirm question is a box in the centre. A sheet rises from the bottom, and its top edge is a new curve
          each time.
        </p>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Remove this role?</DialogTitle>
              <DialogDescription>If you add it again, it needs a new approval.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialogOpen(false)}>
                Keep the role
              </Button>
              <Button variant="destructive" onClick={() => setDialogOpen(false)}>
                Remove role
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>Halaqa facilitation</SheetTitle>
              <SheetDescription>Friday, 10:30 AM. Room 204.</SheetDescription>
            </SheetHeader>
            <Button size="lg" className="mt-6 w-full justify-start" onClick={() => setSheetOpen(false)}>
              Sign me up
            </Button>
          </SheetContent>
        </Sheet>
      </Section>

      <Section title="Rows">
        <RowList>
          <ListRow title="Meet your NeighborNet" detail="Cinco Ranch, 14 members" href="/people" />
          <ListRow title="Halaqa guide" detail="Opens in Google Docs" href="https://docs.google.com" />
          <ListRow title="YM roles" detail="1 role" onClick={() => toast('Row tapped')} />
          <ListRow title="Phone" trailing="(713) 555 0142" />
          <ListRow
            title="A very long title that must wrap to a second line on a small phone and not push the arrow away"
            detail="Islamic Society of Greater Houston, Main Center"
            href="/docs"
          />
        </RowList>
        <p className="text-sm text-muted-foreground">
          Use rows with a line between them, not a grid of cards. A row is at least 56px high.
        </p>
      </Section>

      <Section title="Page header and sections">
        <div className="space-y-6 border p-5">
          <PageHeader title="Docs" actions={<Button size="sm" variant="outline">Action</Button>} />
          <PageSection title="Resources" description="A section has a title and, if it helps, one line of text.">
            <p>Section content</p>
          </PageSection>
        </div>
      </Section>

      <Section title="Empty and error states">
        <StateMessage title="No one matches">Change the search, or clear the filters.</StateMessage>
        <StateMessage
          kind="error"
          title="The list did not load"
          action={{ label: 'Try again', onClick: () => toast('Trying again') }}
        >
          Check your connection, then try again.
        </StateMessage>
        <p className="text-sm text-muted-foreground">
          &quot;Nothing to show&quot; and &quot;it failed&quot; never look the same. An error says what to do next.
        </p>
      </Section>

      <Section title="Whole-screen states">
        <div className="space-y-8 border p-5">
          <OfflineState fill={false} onRetry={() => toast('Trying again')} />
          <NoAccessState fill={false} />
        </div>
        <p className="text-sm text-muted-foreground">
          Offline and no access. Each takes the place of a whole screen, and each has one action.
        </p>
        <Button variant="outline" onClick={() => setSessionOpen(true)}>
          Open the session-ended question
        </Button>
        <p className="text-sm text-muted-foreground">
          A session that ended is a question over the page, so unsaved text stays.
        </p>
        <SessionEndedDialog
          open={sessionOpen}
          onOpenChange={setSessionOpen}
          onSignIn={() => {
            toast('The real question opens Login')
            setSessionOpen(false)
          }}
        />
      </Section>

      <Section title="Loading">
        <div className="space-y-3" aria-hidden="true">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="h-4 w-56" />
        </div>
        <p className="text-sm text-muted-foreground">A skeleton has the shape of the content that is coming.</p>
      </Section>
    </div>
  )
}
