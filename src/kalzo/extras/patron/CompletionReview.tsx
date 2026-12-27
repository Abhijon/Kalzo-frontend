import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api, unwrapData } from "@/lib/api";
import { VintageFilterSelect } from "../VintageFilterSelect";
import "../vintage-dropdowns.css";
import { REVIEW_TAGS, collectReviewTags } from "./reviewTags";

type ExistingReview = { rating: number; body: string; tags: string[] };

const PRESET = new Set<string>(REVIEW_TAGS.map((t) => t.toLowerCase()));

/** Split saved tags into preset toggles + custom ones (first goes in the box, the rest are kept). */
function splitTags(tags: string[]) {
  const selected: Record<string, boolean> = {};
  const custom: string[] = [];
  for (const t of tags) {
    const preset = REVIEW_TAGS.find((p) => p.toLowerCase() === t.toLowerCase());
    if (preset) selected[preset] = true;
    else if (!PRESET.has(t.toLowerCase())) custom.push(t);
  }
  return { selected, first: custom[0] ?? "", rest: custom.slice(1) };
}

export function CompletionReview({
  booking,
  onSaved,
  existing,
  onCancel,
}: {
  booking: string;
  onSaved: () => void;
  /** Set to edit a saved review (PATCH) instead of creating one. */
  existing?: ExistingReview;
  onCancel?: () => void;
}) {
  const isEdit = !!existing;
  const initial = splitTags(existing?.tags ?? []);
  const [rating, setRating] = useState(existing ? String(existing.rating) : "");
  const [body, setBody] = useState(existing?.body ?? "");
  const [rTags, setRTags] = useState<Record<string, boolean>>(initial.selected);
  const [customTag, setCustomTag] = useState(initial.first);
  // Extra custom tags from the saved review that don't fit the single box — kept as-is.
  const [extraTags] = useState<string[]>(initial.rest);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="kl-form kb-review-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          const tags = [...collectReviewTags(rTags, customTag), ...extraTags]
            .filter((t, i, all) => all.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i)
            .slice(0, 12);
          const payload = { rating: Number(rating), body: body.trim(), tags };
          const res = isEdit
            ? await api.reviews.update(booking, payload)
            : await api.reviews.create(booking, payload);
          if (res.error) throw new Error(res.error.message);
          unwrapData(res.data);
          onSaved();
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : isEdit
                ? "Could not update your review."
                : "Could not save review.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{isEdit ? "Edit your review" : "One final bow · rating & review required"}</h3>
      <label>
        Your rating *
        <VintageFilterSelect
          variant="field"
          aria-label="Your rating"
          value={rating}
          options={[
            { value: "", label: "Select rating" },
            ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n}/5` })),
          ]}
          onChange={(e) => setRating(e.target.value)}
        />
      </label>
      <fieldset className="kb-review-tags">
        <legend>Tags</legend>
        <div className="kb-review-tag-row" role="group" aria-label="Review tags">
          {REVIEW_TAGS.map((t) => {
            const on = !!rTags[t];
            return (
              <button
                key={t}
                type="button"
                className={"kpill" + (on ? " is-on" : "")}
                aria-pressed={on}
                onClick={() => {
                  setRTags((prev) => {
                    const next = { ...prev };
                    if (next[t]) delete next[t];
                    else next[t] = true;
                    return next;
                  });
                }}
              >
                {t}
              </button>
            );
          })}
        </div>
        <label className="kb-review-custom-tag">
          Custom tag
          <input
            type="text"
            value={customTag}
            maxLength={40}
            placeholder="Add your own tag"
            onChange={(e) => setCustomTag(e.target.value)}
          />
        </label>
      </fieldset>
      <label>
        Your review *
        <textarea
          required
          value={body}
          maxLength={2000}
          rows={3}
          onChange={(e) => setBody(e.target.value)}
          placeholder="How was the performance?"
        />
      </label>
      <div className="kb-review-actions">
        <Button disabled={busy || !rating || !body.trim()} type="submit">
          {busy ? "Saving…" : isEdit ? "Save changes" : "Complete your review"}
        </Button>
        {isEdit && onCancel ? (
          <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="kl-error">
          {error}
        </p>
      ) : null}
    </form>
  );
}
