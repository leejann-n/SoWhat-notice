"use client";

import clsx from "clsx";
import { SearchX } from "lucide-react";
import { ItemCard } from "@/components/ui";
import { TYPE_META } from "@/components/ui/styles";
import { REVIEW_MESSAGES } from "@/lib/core/review";
import { groupByType, type Draft } from "@/lib/core/items";
import type { Item } from "@/lib/core/types";
import { Button } from "@/components/ui";
import { ItemEditor } from "./ItemEditor";

interface ItemGroupsProps {
  items: Item[];
  now: Date;
  editingId: string | null;
  reviewOpenId: string | null;
  flashIds: ReadonlySet<string>;
  onOpen: (id: string) => void;
  onToggle: (id: string) => void;
  /** 없으면 카드에 ✎·✕를 그리지 않는다(좁은 화면: 메모 시트에서 한다) */
  onEdit?: (id: string) => void;
  onDelete?: (id: string) => void;
  onReview: (id: string) => void;
  onAcknowledge: (id: string) => void;
  onSubmitEdit: (id: string, draft: Draft) => void;
  onCancelEdit: () => void;
}

/** 마감 → 할 일 → 놓치면 → 금지. 그룹 제목에 개수, 빈 그룹은 없다 (FR-14) */
export function ItemGroups(props: ItemGroupsProps) {
  const { items, flashIds, editingId, reviewOpenId } = props;
  return (
    <div className="space-y-6">
      {groupByType(items).map((group) => {
        const meta = TYPE_META[group.type];
        return (
          <section key={group.type} aria-labelledby={`group-${group.type}`} className="space-y-2.5">
            <h3
              id={`group-${group.type}`}
              className={clsx("flex items-baseline gap-1.5 text-[18px] font-bold")}
            >
              <meta.icon aria-hidden="true" className={clsx("size-[18px] self-center", meta.text)} />
              {meta.label}
              <span className={clsx("num", meta.text)}>{group.items.length}</span>
            </h3>
            <ul className="space-y-2.5">
              {group.items.map((item) => {
                const flashing = flashIds.has(item.id);
                return (
                  <li
                    key={item.id}
                    id={`card-${item.id}`}
                    data-item-id={item.id}
                    data-flash={flashing || undefined}
                    className={clsx(
                      "scroll-mt-4 rounded-[10px] transition-shadow",
                      flashing && "ring-2 ring-ink ring-offset-2 ring-offset-canvas",
                    )}
                  >
                    {editingId === item.id ? (
                      <ItemEditor
                        mode="edit"
                        initial={item}
                        onSubmit={(draft) => props.onSubmitEdit(item.id, draft)}
                        onCancel={props.onCancelEdit}
                      />
                    ) : (
                      <ItemCard
                        item={item}
                        now={props.now}
                        showTypeLabel={false}
                        onOpen={props.onOpen}
                        onToggle={props.onToggle}
                        onEdit={props.onEdit}
                        onDelete={props.onDelete}
                        onReview={props.onReview}
                        reviewOpen={reviewOpenId === item.id}
                      >
                        {item.needsReview && reviewOpenId === item.id && (
                          <div data-no-open className="space-y-2 rounded-lg bg-risk-s px-3 py-2.5">
                            <ul className="list-disc space-y-0.5 pl-4 text-[13px] text-ink">
                              {(item.reviewReasons.length
                                ? item.reviewReasons
                                : (["low_confidence"] as const)
                              ).map((reason) => (
                                <li key={reason}>{REVIEW_MESSAGES[reason]}</li>
                              ))}
                            </ul>
                            <Button size="sm" variant="line" onClick={() => props.onAcknowledge(item.id)}>
                              맞아요
                            </Button>
                          </div>
                        )}
                        {item.origin === "ai" && !item.evidence && (
                          <p className="flex items-center gap-1 text-[13px] text-muted">
                            <SearchX aria-hidden="true" className="size-3.5" />
                            근거를 찾지 못했어요
                          </p>
                        )}
                      </ItemCard>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
