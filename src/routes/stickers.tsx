import { useState, useMemo } from "react";
import { useEsas } from "@/lib/esas/store";
import { seatLabel } from "@/lib/esas/allocator";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Download, FileText, Printer } from "lucide-react";
import jsPDF from "jspdf";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/components/AuthProvider";
import { openUpgradePlan } from "@/components/UpgradePlanDialog";

const PRESETS = [
  { id: "2x5", name: "Large (2x5)", cols: 2, rows: 5, fontSize: 24 },
  { id: "3x8", name: "Medium (3x8)", cols: 3, rows: 8, fontSize: 16 },
  { id: "4x10", name: "Small (4x10)", cols: 4, rows: 10, fontSize: 12 },
  { id: "5x12", name: "Mini (5x12)", cols: 5, rows: 12, fontSize: 10 },
  { id: "6x14", name: "Tiny (6x14)", cols: 6, rows: 14, fontSize: 8 },
  { id: "custom", name: "Custom Grid...", cols: 3, rows: 8, fontSize: 16 },
];

export default function StickersPage() {
  const { halls, settings } = useEsas();
  const { profile } = useAuth();
  const isFree = profile?.subscriptionPlan === "Free";
  const [selectedHalls, setSelectedHalls] = useState<string[]>([]);
  const [presetId, setPresetId] = useState("3x8");
  const [paperSize, setPaperSize] = useState<"a3" | "a4" | "a5">("a4");
  const [customCols, setCustomCols] = useState(3);
  const [customRows, setCustomRows] = useState(8);
  const [fontSizeOffset, setFontSizeOffset] = useState([0]);
  const [includeHallNumber, setIncludeHallNumber] = useState(true);
  const [removePadding, setRemovePadding] = useState(false);

  const preset = PRESETS.find(p => p.id === presetId)!;
  const cols = presetId === "custom" ? customCols : preset.cols;
  const rows = presetId === "custom" ? customRows : preset.rows;
  const baseFontSize = presetId === "custom" ? 14 : preset.fontSize;
  
  const allSeatCodes = useMemo(() => {
    const codes: { hallId: string; hallName: string; code: string }[] = [];
    const baseFormat = settings?.seatCodeFormat || "H{hall}-S{seat}";

    let effectiveFormat = baseFormat;
    if (!includeHallNumber) {
      effectiveFormat = effectiveFormat
        .replace(/(?:Hall\s*[-_:]*|H\s*[-_:]*)?{hall}[-_:\s]*/gi, "")
        .replace(/^(?:Hall|H)[-_:\s]+/i, "")
        .replace(/^[-_:\s]+/, "");
      
      if (!effectiveFormat.trim()) {
        effectiveFormat = "{row_letter}{col}";
      }
    }

    halls.forEach((h) => {
      if (!selectedHalls.includes(h.id)) return;
      for (let r = 0; r < h.rows; r++) {
        for (let c = 0; c < h.cols; c++) {
          const hallPrefix = includeHallNumber ? (h.hallNumber || "") : "";
          let code = seatLabel(hallPrefix, r, c, effectiveFormat, h.cols);
          if (!includeHallNumber) {
            code = code.replace(/^(?:Hall\s*[-_:]*|H[-_:]+)/i, "").replace(/^[-_\s:]+/, "");
          }
          codes.push({
            hallId: h.id,
            hallName: h.name,
            code,
          });
        }
      }
    });
    return codes;
  }, [halls, selectedHalls, settings?.seatCodeFormat, includeHallNumber]);

  const toggleAll = () => {
    if (selectedHalls.length === halls.length) setSelectedHalls([]);
    else setSelectedHalls(halls.map((h) => h.id));
  };

  const toggleHall = (id: string) => {
    if (selectedHalls.includes(id)) setSelectedHalls(selectedHalls.filter((h) => h !== id));
    else setSelectedHalls([...selectedHalls, id]);
  };

  const handleDownloadPDF = () => {
    if (isFree) {
      toast.error("Premium Feature: Please upgrade your plan to download stickers.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
      return;
    }
    if (allSeatCodes.length === 0) {
      toast.error("Select at least one hall to generate stickers.");
      return;
    }
    
    // Dimensions in mm
    const doc = new jsPDF({ format: paperSize, unit: "mm" });
    const pageWidth = paperSize === "a3" ? 297 : paperSize === "a4" ? 210 : 148;
    const pageHeight = paperSize === "a3" ? 420 : paperSize === "a4" ? 297 : 210;
    const margin = removePadding ? 0 : 10;
    
    const usableWidth = pageWidth - (margin * 2);
    const usableHeight = pageHeight - (margin * 2);
    
    const cellW = usableWidth / cols;
    const cellH = usableHeight / rows;
    const totalCellsPerPage = cols * rows;
    
    let page = 1;
    let idx = 0;
    
    doc.setFontSize(baseFontSize + fontSizeOffset[0]);
    doc.setLineWidth(0.1);
    doc.setDrawColor(200, 200, 200); // light gray border
    
    while (idx < allSeatCodes.length) {
      if (idx > 0 && idx % totalCellsPerPage === 0) {
        doc.addPage();
        page++;
      }
      
      const localIdx = idx % totalCellsPerPage;
      const c = localIdx % cols;
      const r = Math.floor(localIdx / cols);
      
      const x = margin + (c * cellW);
      const y = margin + (r * cellH);
      
      // Draw dashed border for cut lines
      doc.setLineDashPattern([1, 1], 0);
      doc.rect(x, y, cellW, cellH);
      doc.setLineDashPattern([], 0); // reset
      
      const code = allSeatCodes[idx].code;
      // Center text
      doc.text(code, x + (cellW / 2), y + (cellH / 2), { align: "center", baseline: "middle" });
      
      idx++;
    }
    
    doc.save("seat_stickers.pdf");
    toast.success("Stickers PDF downloaded");
  };

  const handleDownloadCSV = () => {
    if (isFree) {
      toast.error("Premium Feature: Please upgrade your plan to export CSV.", {
        action: { label: "Buy Plan", onClick: () => openUpgradePlan() }
      });
      return;
    }
    if (allSeatCodes.length === 0) {
      toast.error("Select at least one hall");
      return;
    }
    
    // Generate CSV in grid format
    let csvContent = Array.from({ length: cols }).map((_, i) => `"Col ${i + 1}"`).join(",") + "\n";
    
    for (let i = 0; i < allSeatCodes.length; i += cols) {
      const row = allSeatCodes.slice(i, i + cols);
      const rowStrs = row.map(s => `"${s.code}"`);
      // Pad if row is shorter than cols
      while (rowStrs.length < cols) {
        rowStrs.push('""');
      }
      csvContent += rowStrs.join(",") + "\n";
    }

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "seat_codes.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Preview cells (max 1 page)
  const previewCells = allSeatCodes.slice(0, cols * rows);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-4 relative">
      <div>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-3 sm:mb-0">
        <div>
          <h1 className="text-2xl font-semibold">Seat Stickers</h1>
          <p className="text-sm text-muted-foreground">Print physical seat codes for benches</p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <Button variant="outline" className="flex-1 sm:flex-none" onClick={handleDownloadCSV}>
            <FileText className="h-4 w-4 sm:mr-2" /> <span className=" sm:inline">Export CSV</span>
          </Button>
          <Button className="flex-1 sm:flex-none" onClick={handleDownloadPDF}>
            <Download className="h-4 w-4 sm:mr-2" /> <span className=" sm:inline">Download PDF</span>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Settings Panel */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base flex items-center justify-between">
                <span>Select Halls</span>
                <Button variant="ghost" size="sm" onClick={toggleAll} className="h-8 text-xs">
                  {selectedHalls.length === halls.length ? "Deselect All" : "Select All"}
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {halls.length === 0 ? (
                <p className="text-sm text-muted-foreground">No halls available.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-auto pr-2">
                  {halls.map((h) => (
                    <div key={h.id} className="flex items-center space-x-2">
                      <Checkbox id={`h-${h.id}`} checked={selectedHalls.includes(h.id)} onCheckedChange={() => toggleHall(h.id)} />
                      <Label htmlFor={`h-${h.id}`} className="text-sm font-medium leading-none cursor-pointer">
                        {h.name} <span className="text-muted-foreground font-normal">({h.rows * h.cols} seats)</span>
                      </Label>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Layout Settings</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Paper Size</Label>
                <Select value={paperSize} onValueChange={(v: "a3"|"a4"|"a5") => setPaperSize(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="a3">A3 (297 x 420 mm)</SelectItem>
                    <SelectItem value="a4">A4 (210 x 297 mm)</SelectItem>
                    <SelectItem value="a5">A5 (148 x 210 mm)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Grid Layout Preset</Label>
                <Select value={presetId} onValueChange={setPresetId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PRESETS.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {presetId === "custom" && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Columns</Label>
                    <Input type="number" min={1} max={20} value={customCols} onChange={(e) => setCustomCols(parseInt(e.target.value) || 1)} />
                  </div>
                  <div className="space-y-2">
                    <Label>Rows</Label>
                    <Input type="number" min={1} max={30} value={customRows} onChange={(e) => setCustomRows(parseInt(e.target.value) || 1)} />
                  </div>
                </div>
              )}
              <div className="space-y-3 pt-2">
                <div className="flex justify-between">
                  <Label>Font Size Adjust</Label>
                  <span className="text-xs text-muted-foreground">{baseFontSize + fontSizeOffset[0]}pt</span>
                </div>
                <Slider min={-8} max={24} step={1} value={fontSizeOffset} onValueChange={setFontSizeOffset} />
              </div>

              <div className="space-y-3 pt-2 border-t">
                <div className="flex items-center justify-between rounded-lg border p-3 bg-muted/20">
                  <div className="space-y-0.5">
                    <Label htmlFor="include-hall" className="text-sm font-medium cursor-pointer">
                      Include Hall Number
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Show hall prefix in sticker codes
                    </p>
                  </div>
                  <Switch
                    id="include-hall"
                    checked={includeHallNumber}
                    onCheckedChange={setIncludeHallNumber}
                  />
                </div>

                <div className="flex items-center justify-between rounded-lg border p-3 bg-muted/20">
                  <div className="space-y-0.5">
                    <Label htmlFor="remove-padding" className="text-sm font-medium cursor-pointer">
                      Remove Page Padding
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Zero margin / edge-to-edge printing
                    </p>
                  </div>
                  <Switch
                    id="remove-padding"
                    checked={removePadding}
                    onCheckedChange={setRemovePadding}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Preview Panel */}
        <div className="lg:col-span-2">
          <Card className="h-full">
            <CardHeader className="pb-2 border-b">
              <CardTitle className="text-base flex items-center gap-2">
                <Printer className="h-4 w-4" /> Live Preview
              </CardTitle>
              <CardDescription>
                {allSeatCodes.length} total stickers ({Math.ceil(allSeatCodes.length / (cols * rows)) || 0} pages)
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 bg-muted/30 flex justify-center">
              {allSeatCodes.length === 0 ? (
                <div className="flex h-96 items-center justify-center text-muted-foreground text-sm">
                  Select halls to generate preview
                </div>
              ) : (
                <div 
                  className="bg-white border shadow-sm mx-auto transition-all"
                  style={{
                    width: 'min(100%, 400px)',
                    aspectRatio: paperSize === 'a3' ? '297/420' : paperSize === 'a4' ? '210/297' : '148/210',
                    padding: removePadding ? '0px' : '4%',
                    display: 'grid',
                    gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                    gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                  }}
                >
                  {previewCells.map((cell, i) => (
                    <div 
                      key={i} 
                      className="border border-dashed border-gray-300 flex items-center justify-center text-black"
                      style={{
                        // Scale visual font size dynamically relative to grid
                        fontSize: `calc(${baseFontSize + fontSizeOffset[0]}px * 0.7)`
                      }}
                    >
                      {cell.code}
                    </div>
                  ))}
                  {/* Fill empty cells in the preview grid if it's not a full page */}
                  {Array.from({ length: Math.max(0, (cols * rows) - previewCells.length) }).map((_, i) => (
                    <div key={`empty-${i}`} className="border border-dashed border-gray-100" />
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        </div>
      </div>
    </div>
  );
}
