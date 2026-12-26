import { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Video, X } from "lucide-react";
import "./call-nudge.css";

/** Time after opening a conversation before the call popup appears. */
//For testing we kept this 10 secs
const NUDGE_AFTER_MS = 10 * 1000;
//const NUDGE_AFTER_MS = 2 * 60_000;
/**
 * Shows the call popup exactly NUDGE_AFTER_MS after a conversation is opened — every time
 * it's opened, whatever the person is doing (typing included). The one exception: this
 * chat already has an open call (pending request or confirmed call not yet ended).
 *
 * - Waits for the chat's calls to load before deciding, so it never flashes wrongly.
 * - Live: a call scheduled/invited while waiting or while it's open hides it; if that call
 *   is cancelled later in the same visit, the (already due) popup can show again.
 * - Wall clock, so a throttled background tab still fires on time / on return.
 */
export function useCallNudge(
  conversationId: string,
  { callsLoaded, hasOpenCall }: { callsLoaded: boolean; hasOpenCall: boolean },
) {
  const [due, setDue] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setDue(false);
    setDismissed(false);
    if (!conversationId) return;

    const openedAt = Date.now();
    const timer = setTimeout(() => setDue(true), NUDGE_AFTER_MS);
    // Browsers delay timers in hidden tabs; catch up the moment the tab is visible again.
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - openedAt >= NUDGE_AFTER_MS) setDue(true);
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [conversationId]);

  return {
    show: due && !dismissed && callsLoaded && !hasOpenCall,
    close: () => setDismissed(true),
  };
}

export function CallNudgeDialog({
  open,
  participantName,
  onSchedule,
  onDismiss,
}: {
  open: boolean;
  participantName: string;
  onSchedule: () => void;
  onDismiss: () => void;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onDismiss()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="kcn-overlay" />
        <DialogPrimitive.Content
          className="kcn-card"
          // Stays on screen until the person chooses: clicks outside don't close it.
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogPrimitive.Close className="kcn-close" aria-label="Close">
            <X size={18} aria-hidden="true" />
          </DialogPrimitive.Close>
          <span className="kcn-seal" aria-hidden="true">
            <Video size={24} />
          </span>
          <DialogPrimitive.Title className="kcn-title">Want to have a quick call?</DialogPrimitive.Title>
          <DialogPrimitive.Description className="kcn-desc">
            Talk it through with {participantName} on a Zoom call hosted by Kalzo.
          </DialogPrimitive.Description>
          <div className="kcn-actions">
            <button type="button" className="kcn-btn" onClick={onDismiss}>
              Not now
            </button>
            <button type="button" className="kcn-btn kcn-btn--primary" onClick={onSchedule}>
              <Video size={15} aria-hidden="true" />
              Schedule a call
            </button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
