import { AlertCircle, FilterX } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function isNumericDisplay(value: string | number): boolean {
  if (typeof value === 'number') return true;
  return /^(LKR\s*)?[\d,.\s%+-]+$/.test(value.trim());
}

export function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  const numeric = isNumericDisplay(value);

  return (
    <Card className="h-full rounded-[14px] border-border bg-card shadow-sm">
      <CardContent className="flex h-full flex-col justify-between p-5">
        <div className="text-[12.5px] font-medium text-muted-foreground">{label}</div>
        <div
          className={
            numeric
              ? 'mt-1.5 mb-1 font-mono text-[26px] leading-tight font-semibold tracking-tight text-primary tabular-nums'
              : 'mt-1.5 mb-1 font-sans text-lg leading-snug font-semibold tracking-tight text-primary'
          }
        >
          {value}
        </div>
        {sub && <div className="text-xs text-[#647b8c]">{sub}</div>}
      </CardContent>
    </Card>
  );
}

export function LoadingState({ message = 'Loading analytics...' }: { message?: string }) {
  return (
    <Card className="rounded-[14px] border-border bg-card shadow-sm">
      <CardContent className="space-y-3 p-6">
        <div className="text-sm font-medium text-muted-foreground">{message}</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      </CardContent>
    </Card>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <Alert variant="destructive" className="rounded-xl border-destructive/30 bg-card">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Unable to load analytics</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export function EmptyState({
  title = 'No matching records',
  description = 'Try clearing or adjusting your active filters.',
  onReset,
}: {
  title?: string;
  description?: string;
  onReset?: () => void;
}) {
  return (
    <Card className="rounded-[14px] border-border bg-card shadow-sm">
      <CardContent className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="text-sm font-semibold text-primary">{title}</div>
          <div className="text-xs text-muted-foreground">{description}</div>
        </div>
        {onReset && (
          <Button type="button" variant="outline" size="sm" onClick={onReset} className="gap-1.5">
            <FilterX size={14} strokeWidth={1.5} />
            <span>Reset filters</span>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
