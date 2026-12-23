import React, { useState } from "react";
import { useEsas } from "@/lib/esas/store";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PRESET_CLASS_COLORS, getContrastTextColor, autoAssignClassColors } from "@/lib/classColors";
import { Palette, Sparkles, Trash2, Check, RotateCcw } from "lucide-react";
import { toast } from "sonner";

interface ClassColorManagerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedClass?: string | null;
}

export function ClassColorManagerModal({ open, onOpenChange, selectedClass }: ClassColorManagerModalProps) {
  const { students, settings, setClassColor, setClassColors } = useEsas();
  const classColors = settings?.classColors || {};
  const [filter, setFilter] = useState("");

  // Gather unique classes from students & existing settings
  const classesWithCounts = React.useMemo(() => {
    const map = new Map<string, number>();
    students.forEach((s) => {
      if (s.classNumber) {
        map.set(s.classNumber, (map.get(s.classNumber) || 0) + 1);
      }
    });

    // Also include any classes stored in settings even if no current students
    Object.keys(classColors).forEach((cls) => {
      if (!map.has(cls)) {
        map.set(cls, 0);
      }
    });

    const list = Array.from(map.entries()).map(([name, count]) => ({
      name,
      count,
      color: classColors[name] || null,
    }));

    list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }));
    return list;
  }, [students, classColors]);

  const filteredClasses = React.useMemo(() => {
    if (!filter) return classesWithCounts;
    const q = filter.toLowerCase();
    return classesWithCounts.filter((c) => c.name.toLowerCase().includes(q));
  }, [classesWithCounts, filter]);

  const handleAutoAssign = () => {
    const classNames = classesWithCounts.map((c) => c.name);
    const updated = autoAssignClassColors(classNames, classColors);
    setClassColors(updated);
    toast.success("Assigned distinct colors to all classes");
  };

  const handleClearAll = () => {
    setClassColors({});
    toast.info("Cleared all class colors");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col p-6">
        <DialogHeader className="space-y-1">
          <DialogTitle className="text-xl flex items-center gap-2">
            <Palette className="h-5 w-5 text-primary" /> Manage Class Colors
          </DialogTitle>
          <DialogDescription className="text-xs">
            Set custom colors for each class. Students belonging to that class will be highlighted in their assigned color in the seat preview map.
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between gap-2 py-2 border-b">
          <Input
            placeholder="Search classes..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="max-w-xs h-8 text-xs"
          />
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleAutoAssign}
              className="h-8 text-xs gap-1 text-primary border-primary/30 hover:bg-primary/5"
            >
              <Sparkles className="h-3.5 w-3.5" /> Auto-Assign All
            </Button>
            {Object.keys(classColors).length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearAll}
                className="h-8 text-xs gap-1 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear All
              </Button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto pr-1 py-3 space-y-2 min-h-[250px]">
          {filteredClasses.length === 0 ? (
            <div className="text-center text-muted-foreground py-12 text-sm">
              {students.length === 0 ? "No classes or students added yet." : "No matching classes found."}
            </div>
          ) : (
            filteredClasses.map((item) => {
              const hasColor = Boolean(item.color);
              const textColor = hasColor ? getContrastTextColor(item.color!) : undefined;
              const isTargeted = selectedClass === item.name;

              return (
                <div
                  key={item.name}
                  className={`flex items-center justify-between p-2.5 rounded-lg border transition-colors ${
                    isTargeted ? "bg-primary/5 border-primary ring-1 ring-primary/20" : "bg-card hover:bg-accent/40"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-4 h-4 rounded-full border shadow-2xs shrink-0 flex items-center justify-center transition-transform hover:scale-110"
                      style={{
                        backgroundColor: item.color || "transparent",
                        borderColor: item.color ? "transparent" : "var(--border)",
                      }}
                    />
                    <div>
                      <div className="font-semibold text-sm flex items-center gap-2">
                        {item.name}
                        {hasColor && (
                          <span
                            className="px-2 py-0.5 rounded text-[11px] font-bold shadow-2xs"
                            style={{ backgroundColor: item.color!, color: textColor }}
                          >
                            Sample Preview
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-muted-foreground">
                        {item.count} student{item.count === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <ClassColorPickerPopover
                      classNumber={item.name}
                      currentColor={item.color}
                      onSelectColor={(color) => setClassColor(item.name, color)}
                    />
                    {hasColor && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        title="Reset to default"
                        onClick={() => setClassColor(item.name, null)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <DialogFooter className="border-t pt-3 flex items-center justify-between sm:justify-between">
          <p className="text-[11px] text-muted-foreground">
            {Object.keys(classColors).length} / {classesWithCounts.length} classes have custom colors configured
          </p>
          <Button size="sm" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface ClassColorPickerPopoverProps {
  classNumber: string;
  currentColor: string | null;
  onSelectColor: (hex: string | null) => void;
}

export function ClassColorPickerPopover({
  classNumber,
  currentColor,
  onSelectColor,
}: ClassColorPickerPopoverProps) {
  const [open, setOpen] = useState(false);
  const [customHex, setCustomHex] = useState(currentColor || "#2563eb");

  const textColor = currentColor ? getContrastTextColor(currentColor) : undefined;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-8 px-2.5 text-xs gap-1.5 font-medium cursor-pointer"
        >
          {currentColor ? (
            <span
              className="w-3.5 h-3.5 rounded-full border shadow-2xs inline-block shrink-0"
              style={{ backgroundColor: currentColor }}
            />
          ) : (
            <Palette className="h-3.5 w-3.5 text-muted-foreground" />
          )}
          <span>{currentColor ? currentColor.toUpperCase() : "Set Color"}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3 space-y-3" align="end">
        <div className="text-xs font-semibold text-foreground flex items-center justify-between">
          <span>Choose color for {classNumber}</span>
          {currentColor && (
            <button
              onClick={() => {
                onSelectColor(null);
                setOpen(false);
              }}
              className="text-[10px] text-destructive hover:underline cursor-pointer"
            >
              Remove
            </button>
          )}
        </div>

        {/* Preset palette */}
        <div className="grid grid-cols-6 gap-1.5">
          {PRESET_CLASS_COLORS.map((preset) => {
            const isSelected = currentColor?.toLowerCase() === preset.hex.toLowerCase();
            return (
              <button
                key={preset.hex}
                type="button"
                onClick={() => {
                  onSelectColor(preset.hex);
                  setOpen(false);
                }}
                title={preset.name}
                className="w-7 h-7 rounded-md flex items-center justify-center transition-transform hover:scale-110 active:scale-95 border cursor-pointer"
                style={{ backgroundColor: preset.hex, borderColor: "rgba(0,0,0,0.15)" }}
              >
                {isSelected && <Check className="h-4 w-4 text-white drop-shadow-sm" />}
              </button>
            );
          })}
        </div>

        {/* Custom hex / HTML color picker */}
        <div className="pt-2 border-t space-y-1.5">
          <Label className="text-[11px] text-muted-foreground">Custom Color</Label>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={customHex}
              onChange={(e) => {
                setCustomHex(e.target.value);
                onSelectColor(e.target.value);
              }}
              className="h-8 w-10 p-0 border rounded cursor-pointer bg-transparent"
            />
            <Input
              value={customHex}
              onChange={(e) => {
                setCustomHex(e.target.value);
                if (/^#[0-9A-F]{6}$/i.test(e.target.value)) {
                  onSelectColor(e.target.value);
                }
              }}
              placeholder="#2563EB"
              className="h-8 font-mono text-xs uppercase"
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
