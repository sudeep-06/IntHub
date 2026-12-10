import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  requireText?: string;
  tone?: 'primary' | 'danger';
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
  requireText,
  tone = 'primary',
}: ConfirmDialogProps) {
  const [value, setValue] = useState('');
  const canConfirm = requireText === undefined || value.trim() === requireText;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setValue('');
        onOpenChange(next);
      }}
    >
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {requireText ? (
          <label className="mt-3 block text-2xs text-body">
            Type <span className="font-mono text-ink">{requireText}</span> to continue
            <Input
              className="mt-1"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              autoComplete="off"
              aria-describedby={undefined}
            />
          </label>
        ) : null}
        <div className="mt-4 flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            disabled={!canConfirm}
            onClick={() => {
              onConfirm();
              setValue('');
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
