"use client";

import { Button } from "./ui/Button";
import { Sheet } from "./ui/Sheet";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmText: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({ open, title, message, confirmText, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Sheet open={open} onClose={onCancel} title={title} testId="confirm-dialog">
      <p className="mb-6 text-muted">{message}</p>
      <div className="flex gap-3">
        <Button className="flex-1" onClick={onCancel}>
          Cancel
        </Button>
        <Button className="flex-1" variant="danger" onClick={onConfirm} data-testid="confirm">
          {confirmText}
        </Button>
      </div>
    </Sheet>
  );
}
