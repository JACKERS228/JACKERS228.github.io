import React from 'react';
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react';

export function reorderList<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

interface ReorderHandleProps {
  groupKey: string;
  index: number;
  total: number;
  onMove: (fromIndex: number, toIndex: number) => void;
}

export const ReorderHandle: React.FC<ReorderHandleProps> = ({
  groupKey,
  index,
  total,
  onMove,
}) => {
  return (
    <div className="inline-flex items-center gap-0.5 shrink-0">
      <span
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-cms-reorder', JSON.stringify({ groupKey, index }));
          e.dataTransfer.effectAllowed = 'move';
        }}
        title="Drag row to reorder"
        className="cursor-grab active:cursor-grabbing p-1 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-200"
      >
        <GripVertical size={14} />
      </span>
      <button
        type="button"
        disabled={index <= 0}
        onClick={() => onMove(index, index - 1)}
        title="Move up"
        className="p-0.5 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-200 disabled:opacity-25"
      >
        <ArrowUp size={11} />
      </button>
      <button
        type="button"
        disabled={index >= total - 1}
        onClick={() => onMove(index, index + 1)}
        title="Move down"
        className="p-0.5 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-200 disabled:opacity-25"
      >
        <ArrowDown size={11} />
      </button>
    </div>
  );
};

export function makeDropHandlers(
  groupKey: string,
  targetIndex: number,
  onMove: (fromIndex: number, toIndex: number) => void
) {
  return {
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes('application/x-cms-reorder')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      }
    },
    onDrop: (e: React.DragEvent) => {
      const raw = e.dataTransfer.getData('application/x-cms-reorder');
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as { groupKey?: string; index?: number };
        if (parsed.groupKey === groupKey && typeof parsed.index === 'number') {
          e.preventDefault();
          onMove(parsed.index, targetIndex);
        }
      } catch {
        // Ignore malformed drag payload
      }
    },
  };
}
