import { useState, useMemo, useEffect } from "react";
import { useEsas } from "@/lib/esas/store";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import {
  Trash2,
  Plus,
  Minus,
  Edit2,
  Check,
  X,
  LayoutGrid,
  Rows,
  Columns,
  Ban,
  Layers,
  Copy,
  Building2,
  Wand2,
  AlertCircle,
  GripVertical,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Hall, HallBlock } from "@/lib/esas/types";
import { useAuth } from "@/components/AuthProvider";
import { toast } from "sonner";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";
import { seatLabel } from "@/lib/esas/allocator";

const DEFAULT_BLOCKS: HallBlock[] = [
  { id: "b_left", name: "Left", rows: 5, cols: 4 },
  { id: "b_right", name: "Right", rows: 5, cols: 4 },
];

function getNextHallNumberFromHalls(hallsList: Hall[]): string {
  if (!hallsList || hallsList.length === 0) return "1";

  const numbers: number[] = [];
  for (const h of hallsList) {
    const raw = (h.hallNumber || "").trim();
    if (!raw) continue;
    if (/^\d+$/.test(raw)) {
      numbers.push(parseInt(raw, 10));
    } else {
      const match = raw.match(/\d+$/);
      if (match) {
        numbers.push(parseInt(match[0], 10));
      }
    }
  }

  if (numbers.length === 0) {
    return String(hallsList.length + 1);
  }

  const maxNum = Math.max(...numbers);
  return String(maxNum + 1);
}

function BlockLayoutEditor({
  blocks,
  onChange,
  masterRows,
  onMasterRowsChange,
  syncRows,
  onSyncRowsChange,
}: {
  blocks: HallBlock[];
  onChange: (blocks: HallBlock[]) => void;
  masterRows: number;
  onMasterRowsChange: (r: number) => void;
  syncRows: boolean;
  onSyncRowsChange: (sync: boolean) => void;
}) {
  const [draggedBlockId, setDraggedBlockId] = useState<string | null>(null);
  const [dragOverBlockId, setDragOverBlockId] = useState<string | null>(null);
  const is3Parts =
    blocks.length === 3 &&
    blocks[0]?.name.toLowerCase().includes("left") &&
    blocks[1]?.name.toLowerCase().includes("center") &&
    blocks[2]?.name.toLowerCase().includes("right");
  const is2Parts =
    blocks.length === 2 &&
    blocks[0]?.name.toLowerCase().includes("left") &&
    blocks[1]?.name.toLowerCase().includes("right");
  const isSingle = blocks.length === 1;

  const applyPreset = (preset: "3parts" | "2parts" | "single") => {
    if (preset === "3parts") {
      onChange([
        { id: `b_${Date.now()}_1`, name: "Left", rows: masterRows, cols: 2 },
        { id: `b_${Date.now()}_2`, name: "Center", rows: masterRows, cols: 2 },
        { id: `b_${Date.now()}_3`, name: "Right", rows: masterRows, cols: 2 },
      ]);
    } else if (preset === "2parts") {
      onChange([
        { id: `b_${Date.now()}_1`, name: "Left", rows: masterRows, cols: 4 },
        { id: `b_${Date.now()}_2`, name: "Right", rows: masterRows, cols: 4 },
      ]);
    } else if (preset === "single") {
      onChange([{ id: `b_${Date.now()}_1`, name: "Main", rows: masterRows, cols: 6 }]);
    }
  };

  const updateBlock = (index: number, updates: Partial<HallBlock>) => {
    const next = [...blocks];
    next[index] = { ...next[index], ...updates };
    onChange(next);
  };

  const addBlock = () => {
    const nextNum = blocks.length + 1;
    const nextName = nextNum === 2 ? "Right" : nextNum === 3 ? "Center" : `Part ${nextNum}`;
    onChange([
      ...blocks,
      {
        id: `b_${Date.now()}_${nextNum}`,
        name: nextName,
        rows: masterRows,
        cols: 2,
      },
    ]);
  };

  const removeBlock = (index: number) => {
    if (blocks.length <= 1) return;
    onChange(blocks.filter((_, i) => i !== index));
  };

  const reorderBlock = (targetId: string) => {
    if (!draggedBlockId || draggedBlockId === targetId) return;
    const fromIndex = blocks.findIndex((block) => block.id === draggedBlockId);
    const toIndex = blocks.findIndex((block) => block.id === targetId);
    if (fromIndex < 0 || toIndex < 0) return;
    const next = [...blocks];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onChange(next);
  };

  const finishDragging = () => {
    setDraggedBlockId(null);
    setDragOverBlockId(null);
  };

  const handleMasterRowsChange = (newRows: number) => {
    const clamped = Math.max(1, Math.min(50, newRows));
    onMasterRowsChange(clamped);
    if (syncRows) {
      onChange(blocks.map((b) => ({ ...b, rows: clamped })));
    }
  };

  const totalCols = blocks.reduce((sum, b) => sum + b.cols, 0);
  const totalSeats = blocks.reduce((sum, b) => sum + b.rows * b.cols, 0);

  return (
    <div className="space-y-4">
      {/* 1. Quick Layout Preset Buttons */}
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground font-medium">Layout Presets</Label>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => applyPreset("3parts")}
            className={`p-2.5 rounded-lg border text-left transition-all text-xs flex flex-col gap-0.5 cursor-pointer ${
              is3Parts
                ? "border-primary bg-primary/10 text-primary font-semibold shadow-xs"
                : "border-border bg-background hover:border-primary/50 text-foreground"
            }`}
          >
            <div className="flex items-center justify-between">
              <span>Left · Center · Right</span>
              {is3Parts && <Check className="h-3.5 w-3.5 text-primary" />}
            </div>
            {/* <span className="text-[10px] text-muted-foreground font-normal">3 column parts</span> */}
          </button>

          <button
            type="button"
            onClick={() => applyPreset("2parts")}
            className={`p-2.5 rounded-lg border text-left transition-all text-xs flex flex-col gap-0.5 cursor-pointer ${
              is2Parts
                ? "border-primary bg-primary/10 text-primary font-semibold shadow-xs"
                : "border-border bg-background hover:border-primary/50 text-foreground"
            }`}
          >
            <div className="flex items-center justify-between">
              <span>Left · Right</span>
              {is2Parts && <Check className="h-3.5 w-3.5 text-primary" />}
            </div>
            {/* <span className="text-[10px] text-muted-foreground font-normal">2 column parts</span> */}
          </button>

          <button
            type="button"
            onClick={() => applyPreset("single")}
            className={`p-2.5 rounded-lg border text-left transition-all text-xs flex flex-col gap-0.5 cursor-pointer ${
              isSingle
                ? "border-primary bg-primary/10 text-primary font-semibold shadow-xs"
                : "border-border bg-background hover:border-primary/50 text-foreground"
            }`}
          >
            <div className="flex items-center justify-between">
              <span>Single Grid</span>
              {isSingle && <Check className="h-3.5 w-3.5 text-primary" />}
            </div>
            {/* <span className="text-[10px] text-muted-foreground font-normal">1 unified block</span> */}
          </button>
        </div>
      </div>

      {/* 2. Hall Depth (Rows) */}
      <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/20">
        <div className="space-y-0.5">
          <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
            <Rows className="h-3.5 w-3.5 text-primary" />
            Hall Depth (Rows)
          </Label>
          <p className="text-[11px] text-muted-foreground">
            Number of benches/rows from front to back
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 text-xs bg-background"
            disabled={masterRows <= 1}
            onClick={() => handleMasterRowsChange(masterRows - 1)}
          >
            <Minus className="h-3.5 w-3.5" />
          </Button>
          <Input
            type="number"
            min={1}
            max={50}
            value={masterRows || ""}
            onChange={(e) => handleMasterRowsChange(+e.target.value)}
            className="h-8 w-14 text-center font-semibold text-sm bg-background"
          />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-8 w-8 text-xs bg-background"
            onClick={() => handleMasterRowsChange(masterRows + 1)}
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* 3. Sections Configuration List */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
            <Columns className="h-3.5 w-3.5 text-primary" />
            Column Parts (Left to Right)
          </Label>
          <span className="text-[11px] text-muted-foreground">
            {blocks.length} parts · {totalCols} cols · {totalSeats} seats
          </span>
        </div>

        <div className="space-y-2">
          {blocks.map((block, idx) => (
            <div
              key={block.id || idx}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setDragOverBlockId(block.id);
              }}
              onDragLeave={() =>
                setDragOverBlockId((current) => (current === block.id ? null : current))
              }
              onDrop={(event) => {
                event.preventDefault();
                reorderBlock(block.id);
                finishDragging();
              }}
              className={`flex items-center gap-2.5 p-2.5 rounded-lg border bg-background transition-all shadow-2xs ${
                draggedBlockId === block.id ? "opacity-50" : "hover:border-primary/40"
              } ${
                dragOverBlockId === block.id && draggedBlockId !== block.id
                  ? "border-primary ring-2 ring-primary/20 translate-y-0.5"
                  : ""
              }`}
            >
              <button
                type="button"
                draggable
                onDragStart={(event) => {
                  setDraggedBlockId(block.id);
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", block.id);
                }}
                onDragEnd={finishDragging}
                className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
                title={`Drag ${block.name} to reorder`}
                aria-label={`Drag ${block.name} to reorder`}
              >
                <GripVertical className="h-4 w-4" />
              </button>

              {/* Part Name */}
              <div className="flex-1 min-w-0">
                <Input
                  className="h-8 text-xs font-medium bg-muted/30"
                  value={block.name}
                  onChange={(e) => updateBlock(idx, { name: e.target.value })}
                  placeholder={`Part ${idx + 1}`}
                />
              </div>

              {/* Columns Stepper */}
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-7 text-xs"
                  disabled={block.cols <= 1}
                  onClick={() => updateBlock(idx, { cols: Math.max(1, block.cols - 1) })}
                >
                  <Minus className="h-3 w-3" />
                </Button>
                <div className="w-12 text-center text-xs font-semibold font-mono">
                  {block.cols}{" "}
                  <span className="text-[10px] text-muted-foreground font-normal">cols</span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="h-8 w-7 text-xs"
                  onClick={() => updateBlock(idx, { cols: block.cols + 1 })}
                >
                  <Plus className="h-3 w-3" />
                </Button>
              </div>

              {/* Subtotal badge */}
              <Badge variant="secondary" className="text-[11px] h-7 px-2 font-normal shrink-0">
                {block.rows * block.cols} seats
              </Badge>

              {/* Delete button */}
              {blocks.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                  onClick={() => removeBlock(idx)}
                  title="Remove part"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : (
                <div className="w-8 shrink-0" />
              )}
            </div>
          ))}
        </div>

        {/* Add Part Button */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addBlock}
          className="w-full h-8 text-xs border-dashed text-muted-foreground hover:text-primary hover:border-primary/50 gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Another Part / Column
        </Button>
      </div>

      {/* Summary Banner */}
      <div className="flex items-center justify-between p-2.5 rounded-lg bg-primary/5 border border-primary/20 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-foreground">Total Capacity:</span>
          <span className="text-muted-foreground">
            {blocks.map((b) => `${b.name} (${b.cols})`).join(" + ")} × {masterRows} rows
          </span>
        </div>
        <span className="font-bold text-primary">{totalSeats} Seats</span>
      </div>
    </div>
  );
}

function InteractiveSeatGrid({
  rows,
  cols,
  blocks,
  hallNumber,
  reserved = [],
  onToggleSeat,
  onClearAll,
  formatStr,
  isEditing = true,
  noTopBorder = false,
}: {
  rows: number;
  cols: number;
  blocks?: HallBlock[];
  hallNumber?: string;
  reserved?: string[];
  onToggleSeat?: (label: string) => void;
  onClearAll?: () => void;
  formatStr?: string;
  isEditing?: boolean;
  noTopBorder?: boolean;
}) {
  const hasBlocks = Boolean(blocks && blocks.length > 0);

  const blocksWithOffsets = useMemo(() => {
    if (!blocks || blocks.length === 0) return [];
    let runningCol = 0;
    return blocks.map((b) => {
      const startCol = runningCol;
      runningCol += b.cols;
      return { ...b, startCol };
    });
  }, [blocks]);

  const totalCols = hasBlocks ? blocksWithOffsets.reduce((sum, b) => sum + b.cols, 0) : cols;

  const isBlocked = (r: number, c: number) => {
    const rowLetter = String.fromCharCode(65 + r);
    const labelNew = `${rowLetter}${c + 1}`;
    const labelOld = `R${r + 1}C${c + 1}`;
    const customLabel = seatLabel(hallNumber, r, c, formatStr, totalCols);
    return (
      reserved.includes(labelNew) || reserved.includes(labelOld) || reserved.includes(customLabel)
    );
  };

  const totalSeats = hasBlocks ? blocks!.reduce((acc, b) => acc + b.rows * b.cols, 0) : rows * cols;

  let blockedCount = 0;
  if (hasBlocks) {
    blocksWithOffsets.forEach((b) => {
      for (let r = 0; r < b.rows; r++) {
        for (let c = 0; c < b.cols; c++) {
          if (isBlocked(r, b.startCol + c)) {
            blockedCount++;
          }
        }
      }
    });
  } else {
    blockedCount = Array.from({ length: totalSeats }).filter((_, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      return isBlocked(r, c);
    }).length;
  }

  const usableCount = Math.max(0, totalSeats - blockedCount);

  return (
    <div className={`space-y-2 ${noTopBorder ? "mt-1" : "mt-3 pt-3 border-t"}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
            <Ban className="h-3.5 w-3.5 text-destructive" />
            {isEditing ? "Block / Unblock Seats" : "Seat Map & Blocked Seats"}
          </Label>
          <span className="text-[11px] text-muted-foreground">
            ({usableCount} usable ·{" "}
            <span className={blockedCount > 0 ? "text-destructive font-medium" : ""}>
              {blockedCount} blocked
            </span>
            )
          </span>
        </div>
        {isEditing && blockedCount > 0 && onClearAll && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 text-[11px] text-destructive hover:text-destructive hover:bg-destructive/10 px-2"
            onClick={onClearAll}
          >
            Clear All Blocked
          </Button>
        )}
      </div>

      {/* {isEditing && (
        <p className="text-[11px] text-muted-foreground">
          Click any seat below to block/unblock it. Blocked seats will be skipped during exam seating allocation.
        </p>
      )} */}

      {/* Front of Hall indicator */}
      <div className="text-center text-[10px] uppercase tracking-widest text-muted-foreground bg-muted/40 py-1 rounded border border-dashed font-mono">
        ← FRONT OF HALL →
      </div>

      {hasBlocks ? (
        /* Multi-part Layout with Aisles */
        <div className="flex flex-wrap lg:flex-nowrap gap-3 p-3 rounded-lg border bg-muted/20 overflow-x-auto items-start">
          {blocksWithOffsets.map((block, blockIdx) => (
            <div key={block.id || blockIdx} className="flex-1 min-w-[130px] flex flex-col gap-1.5">
              {/* Block Header Pill */}
              <div className="flex items-center justify-between px-2 py-1 bg-background/90 rounded border shadow-2xs text-[11px] font-semibold text-foreground">
                <span className="truncate">{block.name}</span>
                <Badge variant="secondary" className="text-[9px] px-1.5 py-0 h-4">
                  {block.rows}R × {block.cols}C
                </Badge>
              </div>

              {/* Block Seat Grid */}
              <div
                className="grid gap-1.5 p-2 rounded-md border bg-background/60"
                style={{ gridTemplateColumns: `repeat(${block.cols}, minmax(0, 1fr))` }}
              >
                {Array.from({ length: block.rows * block.cols }).map((_, i) => {
                  const r = Math.floor(i / block.cols);
                  const localC = i % block.cols;
                  const globalC = block.startCol + localC;
                  const rowLetter = String.fromCharCode(65 + r);
                  const defaultCode = `${rowLetter}${globalC + 1}`;
                  const label = seatLabel(hallNumber, r, globalC, formatStr, totalCols);
                  const blocked = isBlocked(r, globalC);

                  if (!isEditing) {
                    return (
                      <div
                        key={i}
                        title={
                          blocked
                            ? `${label} (${block.name} - BLOCKED)`
                            : `${label} (${block.name})`
                        }
                        className={`aspect-square rounded border text-[9px] font-medium flex flex-col items-center justify-center p-0.5 transition-all relative ${
                          blocked
                            ? "bg-destructive/15 border-destructive text-destructive font-semibold"
                            : "bg-muted/70 border-border text-muted-foreground"
                        }`}
                      >
                        {blocked ? (
                          <>
                            <Ban className="h-3 w-3 shrink-0 text-destructive mb-0.5" />
                            <span className="leading-none text-[8px] uppercase tracking-tighter">
                              Block
                            </span>
                          </>
                        ) : (
                          <span className="break-all text-center leading-none">{label}</span>
                        )}
                      </div>
                    );
                  }

                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onToggleSeat && onToggleSeat(defaultCode)}
                      title={
                        blocked
                          ? `${label} (${block.name} - BLOCKED, click to unblock)`
                          : `${label} (${block.name} - Usable, click to block)`
                      }
                      className={`aspect-square rounded border text-[9px] font-medium flex flex-col items-center justify-center p-0.5 transition-all cursor-pointer relative group ${
                        blocked
                          ? "bg-destructive/20 border-destructive text-destructive hover:bg-destructive/30 shadow-sm"
                          : "bg-background border-border text-foreground hover:border-destructive hover:bg-destructive/5"
                      }`}
                    >
                      {blocked ? (
                        <>
                          <Ban className="h-3 w-3 shrink-0 text-destructive mb-0.5" />
                          <span className="leading-none text-[8px] font-bold uppercase tracking-tight text-destructive">
                            Blocked
                          </span>
                        </>
                      ) : (
                        <span className="break-all text-center leading-none">{label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Single Grid */
        <div
          className="grid gap-1.5 p-2.5 rounded-lg border bg-muted/20 overflow-x-auto"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: totalSeats }).map((_, i) => {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const rowLetter = String.fromCharCode(65 + r);
            const defaultCode = `${rowLetter}${c + 1}`;
            const label = seatLabel(hallNumber, r, c, formatStr, cols);
            const blocked = isBlocked(r, c);

            if (!isEditing) {
              return (
                <div
                  key={i}
                  title={blocked ? `${label} (BLOCKED)` : label}
                  className={`aspect-square rounded border text-[9px] font-medium flex flex-col items-center justify-center p-0.5 transition-all relative ${
                    blocked
                      ? "bg-destructive/15 border-destructive text-destructive font-semibold"
                      : "bg-muted/70 border-border text-muted-foreground"
                  }`}
                >
                  {blocked ? (
                    <>
                      <Ban className="h-3 w-3 shrink-0 text-destructive mb-0.5" />
                      <span className="leading-none text-[8px] uppercase tracking-tighter">
                        Block
                      </span>
                    </>
                  ) : (
                    <span className="break-all text-center leading-none">{label}</span>
                  )}
                </div>
              );
            }

            return (
              <button
                key={i}
                type="button"
                onClick={() => onToggleSeat && onToggleSeat(defaultCode)}
                title={
                  blocked
                    ? `${label} (BLOCKED - Click to Unblock)`
                    : `${label} (Usable - Click to Block)`
                }
                className={`aspect-square rounded border text-[9px] font-medium flex flex-col items-center justify-center p-0.5 transition-all cursor-pointer relative group ${
                  blocked
                    ? "bg-destructive/20 border-destructive text-destructive hover:bg-destructive/30 shadow-sm"
                    : "bg-background border-border text-foreground hover:border-destructive hover:bg-destructive/5"
                }`}
              >
                {blocked ? (
                  <>
                    <Ban className="h-3 w-3 shrink-0 text-destructive mb-0.5" />
                    <span className="leading-none text-[8px] font-bold uppercase tracking-tight text-destructive">
                      Blocked
                    </span>
                  </>
                ) : (
                  <span className="break-all text-center leading-none">{label}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function HallsPage() {
  const { halls, addHall, addHalls, updateHall, deleteHall, loading, settings } = useEsas();
  const { profile } = useAuth();
  const isFree = profile?.subscriptionPlan === "Free";

  const defaultNextHallNum = useMemo(() => getNextHallNumberFromHalls(halls), [halls]);

  // Form State
  const [form, setForm] = useState<Partial<Hall>>({ rows: 5, cols: 8, reserved: [] });
  const [layoutMode, setLayoutMode] = useState<"grid" | "blocks">("blocks");
  const [formBlocks, setFormBlocks] = useState<HallBlock[]>(DEFAULT_BLOCKS);
  const [masterRows, setMasterRows] = useState(5);
  const [syncRows, setSyncRows] = useState(true);
  const [isFormExpanded, setIsFormExpanded] = useState(false);

  const expandAndFocusHallForm = () => {
    setIsFormExpanded(true);
  };

  // List of halls to create with this shared layout
  const [hallEntries, setHallEntries] = useState<
    { id: string; hallNumber: string; name: string; building: string }[]
  >(() => [{ id: "entry_1", hallNumber: "1", name: "", building: "" }]);
  const [selectedEntryId, setSelectedEntryId] = useState<string>("entry_1");

  // Keep hall number updated to highest + 1 when halls load from database
  useEffect(() => {
    setHallEntries((prev) => {
      if (prev.length === 1) {
        const currentVal = prev[0].hallNumber.trim();
        const isDuplicate = halls.some(
          (h) => (h.hallNumber || "").trim().toLowerCase() === currentVal.toLowerCase(),
        );
        if (!currentVal || isDuplicate || currentVal === "1") {
          return [{ ...prev[0], hallNumber: defaultNextHallNum }];
        }
      }
      return prev;
    });
  }, [defaultNextHallNum, halls]);

  // Edit State
  const [editingHallId, setEditingHallId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="p-6 space-y-4 max-w-6xl mx-auto">
        <Skeleton className="h-8 w-48 mb-6" />
        <Card className="mb-4">
          <CardHeader>
            <Skeleton className="h-5 w-24" />
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-6">
              <Skeleton className="h-10 md:col-span-2" />
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          </CardContent>
        </Card>
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
                <div>
                  <Skeleton className="h-5 w-32 mb-2" />
                  <Skeleton className="h-3 w-48" />
                </div>
                <Skeleton className="h-8 w-8" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-48 w-full mt-2" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const startEdit = (h: Hall) => {
    setEditingHallId(h.id);
    const hasBlocks = Boolean(h.blocks && h.blocks.length > 0);
    setLayoutMode(hasBlocks ? "blocks" : "grid");
    if (hasBlocks) {
      setFormBlocks(JSON.parse(JSON.stringify(h.blocks)));
      setMasterRows(h.rows);
    } else {
      setForm((prev) => ({ ...prev, rows: h.rows, cols: h.cols }));
    }
    setForm({
      building: h.building,
      floor: h.floor,
      reserved: [...(h.reserved || [])],
      rows: h.rows,
      cols: h.cols,
    });

    const editId = `entry_edit_${h.id}`;
    setHallEntries([
      {
        id: editId,
        hallNumber: h.hallNumber || "",
        name: h.name || "",
        building: h.building || "",
      },
    ]);
    setSelectedEntryId(editId);
    setIsFormExpanded(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast.info(`Loaded Hall ${h.hallNumber || h.name} for editing.`);
  };

  const cancelEdit = () => {
    setEditingHallId(null);
    const nextAvailableNum = getNextHallNumberFromHalls(halls);
    const resetId = `entry_${Date.now()}`;
    setHallEntries([{ id: resetId, hallNumber: nextAvailableNum, name: "", building: "" }]);
    setSelectedEntryId(resetId);
    setForm({ rows: 5, cols: 8, reserved: [] });
    setFormBlocks(DEFAULT_BLOCKS);
    setMasterRows(5);
    setIsFormExpanded(false);
  };

  const saveEdit = () => {
    if (!editingHallId) return;
    const current = halls.find((h) => String(h.id) === String(editingHallId));
    if (!current) return;

    const entry = hallEntries[0];
    if (!entry || !entry.hallNumber || !entry.hallNumber.trim()) {
      toast.error("Please enter a hall number.");
      return;
    }

    const rawHallNumber = entry.hallNumber.trim();
    const duplicateHall = halls.find(
      (h) =>
        String(h.id) !== String(editingHallId) &&
        (h.hallNumber || "").trim().toLowerCase() === rawHallNumber.toLowerCase(),
    );
    if (duplicateHall) {
      toast.error(
        `Hall number "${rawHallNumber}" already exists in another hall. Please choose a unique hall number.`,
      );
      return;
    }

    const rawName = entry.name ? entry.name.trim() : "";
    const finalName = rawName || `Hall ${rawHallNumber}`;

    const calculatedRows =
      layoutMode === "blocks" ? Math.max(...formBlocks.map((b) => b.rows)) : form.rows || 5;

    const calculatedCols =
      layoutMode === "blocks" ? formBlocks.reduce((sum, b) => sum + b.cols, 0) : form.cols || 8;

    const updatedHall: Hall = {
      ...current,
      id: String(current.id),
      name: finalName,
      hallNumber: rawHallNumber,
      rows: calculatedRows,
      cols: calculatedCols,
      building: entry.building?.trim() || undefined,
      reserved: [...(form.reserved || [])],
      blocks: layoutMode === "blocks" ? JSON.parse(JSON.stringify(formBlocks)) : undefined,
    };

    updateHall(updatedHall);
    cancelEdit();
    toast.success(`Hall "${rawHallNumber}" updated successfully!`);
  };

  const duplicateEntry = (fromIndex?: number) => {
    const idx = fromIndex !== undefined ? fromIndex : hallEntries.length - 1;
    const source = hallEntries[idx] || { hallNumber: "", name: "", building: "" };

    const numMatch = source.hallNumber.match(/\d+$/);
    const prefixMatch = source.hallNumber ? source.hallNumber.replace(/\d+$/, "") : "";
    const nextNum = numMatch ? +numMatch[0] + 1 : "";
    const nextHallNumber = prefixMatch || nextNum ? `${prefixMatch}${nextNum}` : "";

    const nameNumMatch = source.name.match(/\d+$/);
    const namePrefixMatch = source.name ? source.name.replace(/\d+$/, "") : "";
    const nextNameNum = nameNumMatch ? +nameNumMatch[0] + 1 : "";
    const nextName =
      namePrefixMatch || nextNameNum
        ? `${namePrefixMatch}${nextNameNum}`
        : source.name
          ? `${source.name}`
          : "";

    const newId = `entry_${Date.now()}_${hallEntries.length}`;
    setHallEntries((prev) => [
      ...prev,
      {
        id: newId,
        hallNumber: nextHallNumber,
        name: nextName,
        building: source.building || "",
      },
    ]);
    setSelectedEntryId(newId);
    setIsFormExpanded(true);
  };

  const removeEntry = (index: number) => {
    if (hallEntries.length <= 1) return;
    const target = hallEntries[index];
    const remaining = hallEntries.filter((_, i) => i !== index);
    setHallEntries(remaining);
    if (selectedEntryId === target.id) {
      const nextIdx = Math.max(0, index - 1);
      setSelectedEntryId(remaining[nextIdx].id);
    }
  };

  const updateEntry = (
    index: number,
    updates: Partial<{ hallNumber: string; name: string; building: string }>,
  ) => {
    setHallEntries((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], ...updates };
      return next;
    });
  };

  const add = () => {
    for (let i = 0; i < hallEntries.length; i++) {
      const entry = hallEntries[i];
      if (!entry.hallNumber || !entry.hallNumber.trim()) {
        toast.error(`Please enter a hall number for Hall #${i + 1}.`);
        return;
      }
    }

    // Check duplicate numbers
    const batchNumbers = new Map<string, number>();
    for (let i = 0; i < hallEntries.length; i++) {
      const norm = hallEntries[i].hallNumber.trim().toLowerCase();
      if (batchNumbers.has(norm)) {
        const firstIdx = batchNumbers.get(norm)! + 1;
        toast.error(
          `Duplicate hall number "${hallEntries[i].hallNumber.trim()}" in Hall #${firstIdx} and Hall #${i + 1}. Each hall must have a unique hall number.`,
        );
        return;
      }
      batchNumbers.set(norm, i);
    }

    for (let i = 0; i < hallEntries.length; i++) {
      const num = hallEntries[i].hallNumber.trim();
      const existingHall = halls.find(
        (h) => (h.hallNumber || "").trim().toLowerCase() === num.toLowerCase(),
      );
      if (existingHall) {
        toast.error(
          `Hall number "${num}" already exists in saved halls. Please choose a unique hall number.`,
        );
        return;
      }
    }

    if (isFree && halls.length + hallEntries.length > 2) {
      toast.error(
        `Free plan allows maximum 2 halls (you currently have ${halls.length}). Adding ${hallEntries.length} halls exceeds the limit. Please upgrade your plan.`,
        {
          action: {
            label: "Buy Plan",
            onClick: () => openUpgradePlan(),
          },
        },
      );
      return;
    }

    const calculatedRows =
      layoutMode === "blocks" ? Math.max(...formBlocks.map((b) => b.rows)) : form.rows || 6;

    const calculatedCols =
      layoutMode === "blocks" ? formBlocks.reduce((sum, b) => sum + b.cols, 0) : form.cols || 6;

    const now = Date.now();
    const newHalls: Hall[] = hallEntries.map((entry, idx) => {
      const hallNum = entry.hallNumber.trim();
      const hallName = entry.name?.trim() || `Hall ${hallNum}`;
      return {
        id: `hall_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        name: hallName,
        hallNumber: hallNum,
        rows: calculatedRows,
        cols: calculatedCols,
        building: entry.building?.trim() || undefined,
        reserved: [...(form.reserved || [])],
        blocks: layoutMode === "blocks" ? JSON.parse(JSON.stringify(formBlocks)) : undefined,
      };
    });

    if (newHalls.length === 1) {
      addHall(newHalls[0]);
      toast.success(
        `Hall "${newHalls[0].hallNumber ? `Hall ${newHalls[0].hallNumber}` : newHalls[0].name}" added successfully!`,
      );
    } else {
      addHalls(newHalls);
      toast.success(`Successfully created ${newHalls.length} halls with the same layout!`);
    }

    const nextAvailableNum = getNextHallNumberFromHalls([...halls, ...newHalls]);

    const resetId = `entry_${Date.now()}`;
    setHallEntries([{ id: resetId, hallNumber: nextAvailableNum, name: "", building: "" }]);
    setSelectedEntryId(resetId);
    setForm({ rows: 5, cols: 8, reserved: [] });
    setFormBlocks(DEFAULT_BLOCKS);
    setMasterRows(5);
    setIsFormExpanded(false);
  };

  const useAsTemplate = (h: Hall) => {
    const hasBlocks = Boolean(h.blocks && h.blocks.length > 0);
    setLayoutMode(hasBlocks ? "blocks" : "grid");
    if (hasBlocks) {
      setFormBlocks(JSON.parse(JSON.stringify(h.blocks)));
      setMasterRows(h.rows);
    } else {
      setForm((prev) => ({ ...prev, rows: h.rows, cols: h.cols }));
    }
    setForm((prev) => ({
      ...prev,
      building: h.building,
      floor: h.floor,
      reserved: [...(h.reserved || [])],
    }));

    const templateId = `entry_${Date.now()}`;
    setHallEntries([
      { id: templateId, hallNumber: defaultNextHallNum, name: "", building: h.building || "" },
    ]);
    setSelectedEntryId(templateId);
    setEditingHallId(null);
    setIsFormExpanded(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast.success(`Loaded layout from Hall ${h.hallNumber || h.name} as template.`);
  };

  const toggleSeatBlock = (label: string) => {
    const current = form.reserved || [];
    const updated = current.includes(label)
      ? current.filter((l) => l !== label)
      : [...current, label];
    setForm({ ...form, reserved: updated });
  };

  const activeAddRows =
    layoutMode === "blocks" ? Math.max(...formBlocks.map((b) => b.rows)) : form.rows || 5;

  const activeAddCols =
    layoutMode === "blocks" ? formBlocks.reduce((sum, b) => sum + b.cols, 0) : form.cols || 8;
  const totalAvailableSeats = halls.reduce(
    (total, hall) => total + Math.max(0, hall.rows * hall.cols - (hall.reserved?.length || 0)),
    0,
  );

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-5">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground">
            <span>Exam Halls</span>
            <Badge variant="secondary" className="text-xs font-semibold px-2 py-0.5">
              {halls.length} Configured
            </Badge>
            <Badge
              variant="outline"
              className="text-xs font-semibold px-2 py-0.5 text-emerald-700 border-emerald-600/30 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/30"
            >
              {totalAvailableSeats} Available Seats
            </Badge>
          </h1>
          {/* <p className="text-xs text-muted-foreground mt-0.5">
            Configure examination halls, standard seating capacities, and room layouts.
          </p> */}
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" size="sm" className="h-8 gap-1.5" onClick={expandAndFocusHallForm}>
            <Plus className="h-3.5 w-3.5" />
            Add New Hall
          </Button>
          {halls.length > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs text-destructive border-destructive/30 hover:bg-destructive/10 hover:border-destructive/60 gap-1.5 font-semibold cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  Delete All Halls ({halls.length})
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete All Exam Halls?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This action cannot be undone. All{" "}
                    <span className="font-semibold text-foreground">
                      {halls.length} configured exam halls
                    </span>{" "}
                    and their layouts will be permanently deleted.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction
                    className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    onClick={() => {
                      halls.forEach((h) => deleteHall(h.id));
                      toast.success("All exam halls deleted successfully.");
                    }}
                  >
                    Delete All Halls
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      {/* Main Add / Edit Hall Form */}
      <Dialog
        open={isFormExpanded}
        onOpenChange={(open) => {
          if (!open && editingHallId) {
            cancelEdit();
          } else {
            setIsFormExpanded(open);
          }
        }}
      >
        <DialogContent className="max-w-[min(96vw,72rem)] max-h-[92vh] overflow-y-auto p-0 gap-0">
          <DialogHeader className="sr-only">
            <DialogTitle>{editingHallId ? "Edit Hall" : "Add New Hall"}</DialogTitle>
            <DialogDescription>
              Configure hall details, seating layout, and blocked seats.
            </DialogDescription>
          </DialogHeader>
          <Card
            className={`border-0 shadow-none rounded-none ${editingHallId ? "ring-2 ring-inset ring-primary/30" : ""}`}
          >
            <CardHeader className="pb-3 border-b bg-muted/15">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base flex items-center gap-2 text-foreground font-semibold flex-wrap">
                    {editingHallId ? (
                      <>
                        <Edit2 className="h-4 w-4 text-primary" />
                        <span>
                          Edit Hall{" "}
                          {hallEntries[0]?.hallNumber ? `#${hallEntries[0]?.hallNumber}` : ""}
                        </span>
                        <Badge
                          variant="default"
                          className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 text-xs font-semibold"
                        >
                          Editing
                        </Badge>
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4 text-primary" />
                        <span>Add New Hall</span>
                        {hallEntries.length > 1 && (
                          <Badge
                            variant="secondary"
                            className="bg-primary/10 text-primary border-primary/20 text-xs font-semibold"
                          >
                            {hallEntries.length} Halls
                          </Badge>
                        )}
                      </>
                    )}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {editingHallId
                      ? "Modify hall details, adjust grid/parts dimensions, and click seats to block or unblock."
                      : "Configure hall details and seat layout. Click Duplicate to create multiple halls sharing this exact seating setup."}
                  </p>
                </div>

                {/* Template Selector on the right of header */}
                {!editingHallId && halls.length > 0 && (
                  <div className="flex items-center gap-2 shrink-0">
                    <Select
                      value=""
                      onValueChange={(val) => {
                        const selected = halls.find((h) => String(h.id) === String(val));
                        if (selected) {
                          useAsTemplate(selected);
                        }
                      }}
                    >
                      <SelectTrigger className="h-8 text-xs min-w-[190px] bg-background border-dashed border-primary/40 text-primary hover:bg-primary/5 shadow-2xs font-medium cursor-pointer">
                        <Wand2 className="h-3.5 w-3.5 mr-1.5 shrink-0 text-primary" />
                        <SelectValue placeholder="Use Hall Template..." />
                      </SelectTrigger>
                      <SelectContent align="end" className="max-h-60">
                        <SelectGroup>
                          <SelectLabel className="text-xs text-muted-foreground">
                            Select Hall Layout Template
                          </SelectLabel>
                          {halls.map((h) => (
                            <SelectItem
                              key={h.id}
                              value={String(h.id)}
                              className="text-xs cursor-pointer py-1.5"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-foreground">
                                  Hall {h.hallNumber}
                                </span>
                                {h.name && (
                                  <span className="text-muted-foreground text-[11px]">
                                    ({h.name})
                                  </span>
                                )}
                                <span className="text-[10px] text-muted-foreground/80 bg-muted px-1.5 py-0.5 rounded ml-auto">
                                  {h.rows}×{h.cols} ({h.rows * h.cols} seats)
                                </span>
                              </div>
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-5 pt-4">
              {/* Section 1: Hall Details */}
              <div className="space-y-3" onClick={() => setIsFormExpanded(true)}>
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <Building2 className="h-3.5 w-3.5 text-primary" />
                    Hall Details {hallEntries.length > 1 && `(${hallEntries.length} Halls)`}
                  </Label>
                </div>

                {/* Horizontal Hall Header Chips when multiple halls exist */}
                {hallEntries.length > 1 && (
                  <div className="flex items-center gap-1.5 flex-wrap p-1.5 bg-muted/30 rounded-lg border">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground tracking-wider px-1">
                      Halls:
                    </span>
                    {hallEntries.map((e, i) => {
                      const isCurSelected = e.id === selectedEntryId;
                      return (
                        <button
                          key={e.id}
                          type="button"
                          onClick={() => setSelectedEntryId(e.id)}
                          className={`h-7 px-3 rounded-md text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                            isCurSelected
                              ? "bg-primary text-primary-foreground font-semibold shadow-xs"
                              : "bg-background hover:bg-muted text-foreground border border-border/80"
                          }`}
                        >
                          <span className="text-[10px] opacity-75">#{i + 1}</span>
                          <span>{e.hallNumber ? `Hall ${e.hallNumber}` : `Hall #${i + 1}`}</span>
                          {e.name && (
                            <span className="text-[10px] opacity-75 truncate max-w-[90px]">
                              ({e.name})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Selected Hall Form Inputs */}
                {(() => {
                  const activeIdx = Math.max(
                    0,
                    hallEntries.findIndex((e) => e.id === selectedEntryId),
                  );
                  const entry = hallEntries[activeIdx] || hallEntries[0];
                  if (!entry) return null;

                  return (
                    <div
                      key={entry.id}
                      className="p-3.5 rounded-lg border bg-muted/15 space-y-3 relative"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge variant="default" className="h-5 px-1.5 text-[10px] font-bold">
                            #{activeIdx + 1}
                          </Badge>
                          <span className="text-xs font-semibold text-foreground">
                            {entry.hallNumber
                              ? `Hall #${entry.hallNumber}`
                              : `Hall #${activeIdx + 1}`}
                          </span>
                          {hallEntries.length > 1 && (
                            <span className="text-[11px] text-muted-foreground hidden sm:inline">
                              (Editing Hall #{activeIdx + 1} of {hallEntries.length})
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-6 text-[11px] text-primary hover:bg-primary/10 px-2 gap-1 cursor-pointer font-medium"
                            onClick={() => duplicateEntry(activeIdx)}
                            title="Duplicate this hall"
                          >
                            <Copy className="h-3 w-3" /> Duplicate
                          </Button>
                          {hallEntries.length > 1 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                              onClick={() => removeEntry(activeIdx)}
                              title="Remove hall"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <Label
                            htmlFor={`hall-num-${entry.id}`}
                            className="text-xs font-medium text-foreground"
                          >
                            Hall Number <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            id={`hall-num-${entry.id}`}
                            type="text"
                            value={entry.hallNumber}
                            readOnly
                            aria-readonly="true"
                            onFocus={() => setIsFormExpanded(true)}
                            onClick={() => setIsFormExpanded(true)}
                            title="Hall number is generated automatically"
                            className="mt-1 h-8 cursor-not-allowed bg-muted text-xs font-semibold text-muted-foreground"
                          />
                        </div>
                        <div>
                          <Label
                            htmlFor={`hall-name-${entry.id}`}
                            className="text-xs font-medium text-muted-foreground"
                          >
                            Hall Name (optional)
                          </Label>
                          <Input
                            id={`hall-name-${entry.id}`}
                            value={entry.name}
                            onFocus={() => setIsFormExpanded(true)}
                            onClick={() => setIsFormExpanded(true)}
                            onChange={(e) => updateEntry(activeIdx, { name: e.target.value })}
                            placeholder="e.g. Hall 1"
                            className="mt-1 h-8 text-xs bg-background"
                          />
                        </div>
                        <div>
                          <Label
                            htmlFor={`hall-bld-${entry.id}`}
                            className="text-xs font-medium text-muted-foreground"
                          >
                            Building
                          </Label>
                          <Input
                            id={`hall-bld-${entry.id}`}
                            value={entry.building}
                            onFocus={() => setIsFormExpanded(true)}
                            onClick={() => setIsFormExpanded(true)}
                            onChange={(e) => updateEntry(activeIdx, { building: e.target.value })}
                            placeholder="e.g. Main Block"
                            className="mt-1 h-8 text-xs bg-background"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* {isFormExpanded && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => duplicateEntry()}
                className="w-full h-8 text-xs border-dashed text-primary hover:bg-primary/5 gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add / Duplicate Another Hall
              </Button>
            )} */}
              </div>

              {/* Section 2: Seat Layout Configuration & Live Seat Preview */}
              {isFormExpanded && (
                <div className="space-y-4 pt-2 border-t">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start pt-1">
                    {/* Left Column: Layout Editor */}
                    <div className="lg:col-span-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                          <LayoutGrid className="h-3.5 w-3.5 text-primary" />
                          <span>Seat Layout Configuration</span>
                        </Label>
                        <div className="flex items-center gap-1 bg-muted p-0.5 rounded-lg text-xs">
                          <button
                            type="button"
                            onClick={() => setLayoutMode("grid")}
                            className={`px-2.5 py-1 rounded-md transition-all font-medium flex items-center gap-1 cursor-pointer ${
                              layoutMode === "grid"
                                ? "bg-background text-foreground shadow-2xs font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            <Columns className="h-3 w-3" />
                            Single Grid
                          </button>
                          <button
                            type="button"
                            onClick={() => setLayoutMode("blocks")}
                            className={`px-2.5 py-1 rounded-md transition-all font-medium flex items-center gap-1 cursor-pointer ${
                              layoutMode === "blocks"
                                ? "bg-background text-foreground shadow-2xs font-semibold"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            <Layers className="h-3 w-3" />
                            Parts (Left, Center, Right)
                          </button>
                        </div>
                      </div>
                      {layoutMode === "blocks" ? (
                        <BlockLayoutEditor
                          blocks={formBlocks}
                          onChange={setFormBlocks}
                          masterRows={masterRows}
                          onMasterRowsChange={setMasterRows}
                          syncRows={syncRows}
                          onSyncRowsChange={setSyncRows}
                        />
                      ) : (
                        <div className="space-y-3">
                          {/* Rows Stepper */}
                          <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/20">
                            <div className="space-y-0.5">
                              <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                                <Rows className="h-3.5 w-3.5 text-primary" />
                                Hall Depth (Rows)
                              </Label>
                              <p className="text-[11px] text-muted-foreground">
                                Number of benches/rows from front to back
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-8 w-8 text-xs bg-background"
                                disabled={(form.rows || 5) <= 1}
                                onClick={() =>
                                  setForm({ ...form, rows: Math.max(1, (form.rows || 5) - 1) })
                                }
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </Button>
                              <Input
                                type="number"
                                min={1}
                                max={50}
                                value={form.rows ?? 5}
                                onChange={(e) =>
                                  setForm({ ...form, rows: Math.max(1, +e.target.value || 1) })
                                }
                                className="h-8 w-14 text-center font-semibold text-sm bg-background"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-8 w-8 text-xs bg-background"
                                onClick={() => setForm({ ...form, rows: (form.rows || 5) + 1 })}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>

                          {/* Columns Stepper */}
                          <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/20">
                            <div className="space-y-0.5">
                              <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                                <Columns className="h-3.5 w-3.5 text-primary" />
                                Columns (Width)
                              </Label>
                              <p className="text-[11px] text-muted-foreground">
                                Seats per row from left to right
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-8 w-8 text-xs bg-background"
                                disabled={(form.cols || 8) <= 1}
                                onClick={() =>
                                  setForm({ ...form, cols: Math.max(1, (form.cols || 8) - 1) })
                                }
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </Button>
                              <Input
                                type="number"
                                min={1}
                                max={50}
                                value={form.cols ?? 8}
                                onChange={(e) =>
                                  setForm({ ...form, cols: Math.max(1, +e.target.value || 1) })
                                }
                                className="h-8 w-14 text-center font-semibold text-sm bg-background"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-8 w-8 text-xs bg-background"
                                onClick={() => setForm({ ...form, cols: (form.cols || 8) + 1 })}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between p-2.5 rounded-lg bg-primary/5 border border-primary/20 text-xs">
                            <span className="font-semibold text-foreground">Total Capacity:</span>
                            <span className="font-bold text-primary">
                              {(form.rows || 5) * (form.cols || 8)} Seats
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Right Column: Live Seat Preview & Blocking Box */}
                    <div className="lg:col-span-6 p-4 rounded-xl border border-border bg-card shadow-2xs space-y-2">
                      {/* <div className="flex items-center gap-2">
                      <Ban className="h-4 w-4 text-destructive shrink-0" />
                      <span className="text-xs font-semibold text-foreground">Live Seat Preview & Blocking</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Preview your aisle and seating layout in real time. Click any seat to block or unblock it.
                    </p> */}

                      <InteractiveSeatGrid
                        rows={activeAddRows}
                        cols={activeAddCols}
                        blocks={layoutMode === "blocks" ? formBlocks : undefined}
                        hallNumber={hallEntries[0]?.hallNumber}
                        reserved={form.reserved || []}
                        onToggleSeat={(label) => toggleSeatBlock(label)}
                        onClearAll={() => setForm({ ...form, reserved: [] })}
                        formatStr={settings?.seatCodeFormat}
                        isEditing={true}
                        noTopBorder={true}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Actions Footer */}
              {isFormExpanded && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t">
                  <div className="flex items-center gap-2 flex-wrap">
                    {editingHallId ? (
                      <>
                        <Button
                          onClick={saveEdit}
                          className="font-semibold gap-1.5 cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90 shadow-xs"
                        >
                          <Check className="h-4 w-4" />
                          Update Hall
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 text-xs gap-1.5 cursor-pointer font-medium"
                          onClick={cancelEdit}
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel Edit
                        </Button>
                      </>
                    ) : (
                      <>
                        <Button
                          onClick={add}
                          className="font-semibold gap-1.5 cursor-pointer bg-slate-900 text-white hover:bg-slate-800 dark:bg-primary dark:text-primary-foreground"
                        >
                          <Plus className="h-4 w-4" />
                          {hallEntries.length > 1
                            ? `Create ${hallEntries.length} Halls with This Layout`
                            : "Create Hall with This Layout"}
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-9 text-xs gap-1.5 text-primary border-primary/30 hover:bg-primary/5 cursor-pointer font-medium"
                          onClick={() => duplicateEntry()}
                          title="Duplicate / Add another hall with this layout"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Duplicate
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </DialogContent>
      </Dialog>

      {/* Configured Exam Halls Directory List */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-foreground">
            Configured Exam Halls ({halls.length})
          </h2>
        </div>

        {halls.length === 0 ? (
          <Card className="p-8 text-center text-muted-foreground border-dashed">
            <Building2 className="h-10 w-10 mx-auto text-muted-foreground/50 mb-3" />
            <h3 className="font-semibold text-foreground text-sm">No exam halls added yet</h3>
            <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
              Use Add New Hall to create your first hall, or configure multiple halls at once.
            </p>
            <Button
              type="button"
              size="sm"
              className="mt-4 gap-1.5"
              onClick={expandAndFocusHallForm}
            >
              <Plus className="h-3.5 w-3.5" />
              Add New Hall
            </Button>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {halls.map((h) => {
              const isBeingEdited = String(editingHallId) === String(h.id);
              const hasBlocks = Boolean(h.blocks && h.blocks.length > 0);

              const totalCapacity = hasBlocks
                ? h.blocks!.reduce((sum, b) => sum + b.rows * b.cols, 0)
                : h.rows * h.cols;

              const blockedCount = (h.reserved || []).length;
              const usableCount = Math.max(0, totalCapacity - blockedCount);

              return (
                <Card
                  key={h.id}
                  className={`transition-all hover:border-primary/40 ${
                    isBeingEdited ? "ring-2 ring-primary/40 border-primary bg-primary/[0.02]" : ""
                  }`}
                >
                  <CardHeader className="p-4 pb-2 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 flex-wrap min-w-0">
                        <CardTitle className="text-base font-bold leading-normal">
                          {h.hallNumber ? `Hall ${h.hallNumber}` : h.name}
                        </CardTitle>
                        {h.name && h.hallNumber && h.name !== `Hall ${h.hallNumber}` && (
                          <Badge
                            variant="outline"
                            className="text-xs font-normal text-muted-foreground bg-muted/40 border-border/80"
                          >
                            {h.name}
                          </Badge>
                        )}
                        {hasBlocks && (
                          <Badge
                            variant="secondary"
                            className="text-[11px] font-medium gap-1 text-primary bg-primary/10 border-primary/20 shrink-0"
                          >
                            <Layers className="h-3 w-3" />
                            {h.blocks!.length} Parts
                          </Badge>
                        )}
                        {blockedCount > 0 && (
                          <Badge
                            variant="destructive"
                            className="text-[11px] font-medium gap-1 shrink-0"
                          >
                            <Ban className="h-3 w-3" />
                            {blockedCount} blocked
                          </Badge>
                        )}
                        {isBeingEdited && (
                          <Badge
                            variant="default"
                            className="text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30"
                          >
                            Editing Above
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0 self-start sm:self-center">
                        <Button
                          size="sm"
                          variant={isBeingEdited ? "default" : "outline"}
                          className="h-7 text-xs gap-1 px-2.5 cursor-pointer font-medium"
                          onClick={() => startEdit(h)}
                        >
                          <Edit2 className="h-3 w-3" />
                          Edit / Block
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete Exam Hall</AlertDialogTitle>
                              <AlertDialogDescription>
                                Are you sure you want to delete{" "}
                                <span className="font-semibold text-foreground">
                                  "{h.hallNumber ? `Hall ${h.hallNumber}` : h.name}"
                                </span>
                                ? This action will remove this hall configuration permanently.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
                                onClick={() => {
                                  if (editingHallId === h.id) {
                                    cancelEdit();
                                  }
                                  deleteHall(h.id);
                                  toast.success(
                                    `Hall "${h.hallNumber ? `Hall ${h.hallNumber}` : h.name}" deleted successfully.`,
                                  );
                                }}
                              >
                                Delete Hall
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>

                    {/* Hall Subtitle info */}
                    <p className="text-xs text-muted-foreground">
                      {hasBlocks ? (
                        <span className="text-foreground/90 font-medium">
                          {h.blocks!.map((b) => `${b.name} (${b.rows}×${b.cols})`).join(" · ")}
                        </span>
                      ) : (
                        <span>
                          {h.rows} rows × {h.cols} cols
                        </span>
                      )}
                      {" · "}
                      <span className="font-medium text-foreground">{usableCount} usable</span>
                      {blockedCount > 0 ? ` (${blockedCount} blocked)` : ""}
                      {h.building ? ` · ${h.building}` : ""}
                    </p>
                  </CardHeader>

                  <CardContent>
                    <InteractiveSeatGrid
                      rows={h.rows}
                      cols={h.cols}
                      blocks={h.blocks}
                      hallNumber={h.hallNumber}
                      reserved={h.reserved || []}
                      formatStr={settings?.seatCodeFormat}
                      isEditing={false}
                    />
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
