"use client";

import { Chip, SegmentedControl } from "@/components/ui";
import { TYPE_META } from "@/components/ui/styles";
import { TYPE_ORDER } from "@/lib/core/items";
import type { HomeFilter } from "@/lib/core/home";
import type { ItemType } from "@/lib/core/types";

export type HomeView = "list" | "calendar";

interface FilterBarProps {
  view: HomeView;
  filter: HomeFilter;
  onView: (view: HomeView) => void;
  onFilter: (filter: HomeFilter) => void;
}

/** [☰ 목록 | ▦ 달력] 전환과 필터 칩(전체·마감·할 일·놓치면·금지·완료 숨기기) (7.1-4) */
export function FilterBar({ view, filter, onView, onFilter }: FilterBarProps) {
  const toggleType = (type: ItemType) => {
    const types = filter.types.includes(type) ? filter.types.filter((t) => t !== type) : [...filter.types, type];
    onFilter({ ...filter, types });
  };
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <SegmentedControl
        label="보기"
        value={view}
        onChange={onView}
        options={[
          { value: "list", label: "☰ 목록" },
          { value: "calendar", label: "▦ 달력" },
        ]}
      />
      <div role="group" aria-label="필터" className="flex flex-wrap items-center gap-2">
        <Chip selected={filter.types.length === 0} onClick={() => onFilter({ ...filter, types: [] })}>
          전체
        </Chip>
        {TYPE_ORDER.map((type) => (
          <Chip key={type} selected={filter.types.includes(type)} onClick={() => toggleType(type)}>
            {TYPE_META[type].label}
          </Chip>
        ))}
        <Chip selected={filter.hideDone} onClick={() => onFilter({ ...filter, hideDone: !filter.hideDone })}>
          완료 숨기기
        </Chip>
      </div>
    </div>
  );
}
