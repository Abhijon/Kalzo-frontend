import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import "./VintageNotice.css";

export function VintageNotice({
  open,
  onOpenChange,
  title,
  description,
  kicker = "Kalzo notice",
  tone = "info",
  confirmLabel = "Continue",
  cancelLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  kicker?: string;
  tone?: "info" | "success" | "warn";
  confirmLabel?: string;
  /** When set, shows a cancel button (confirm-style notice). */
  cancelLabel?: string;
  onConfirm?: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="kv-notice" overlayClassName="kv-notice-overlay" data-tone={tone}>
        <div className="kv-notice-inner">
          <AlertDialogHeader className="space-y-2 text-left">
            <p className="kv-notice-kicker">{kicker}</p>
            <div className="kv-notice-flourish" aria-hidden="true">
              ❦
            </div>
            <AlertDialogTitle className="kv-notice-title">{title}</AlertDialogTitle>
            <AlertDialogDescription className="kv-notice-body">
              {description}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="kv-notice-actions">
            {cancelLabel ? (
              <AlertDialogCancel className="kv-notice-secondary">{cancelLabel}</AlertDialogCancel>
            ) : null}
            <AlertDialogAction
              className="kv-notice-primary"
              onClick={() => {
                onConfirm?.();
              }}
            >
              {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
