// text-tools.js — Interactive movable, resizable, editable text objects for Slate

class SlateTextManager {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.items = [];
    this.selectedId = null;
    this.activeAction = null; // 'drag' | 'resize' | null
    this.resizeCorner = null; // 'nw' | 'ne' | 'sw' | 'se'
    this.startPoint = { x: 0, y: 0 };
    this.initialItemState = null;

    this.defaultFontFamily = options.fontFamily || "Inter, system-ui, sans-serif";
    this.defaultColor = options.defaultColor || "#F8FAFC";
    this.handleColor = options.handleColor || "#D4AF37";
    this.onChange = options.onChange || (() => {});
    this.onSelectionChange = options.onSelectionChange || (() => {});
  }

  addText(text, x, y, options = {}) {
    const cleanText = (text || "").trim();
    if (!cleanText) return null;

    const item = {
      id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: cleanText,
      x,
      y,
      fontSize: options.fontSize || 28,
      color: options.color || this.defaultColor,
      fontFamily: options.fontFamily || this.defaultFontFamily
    };

    this.items.push(item);
    this.select(item.id);
    this.onChange(this.items);
    return item;
  }

  getSelected() {
    return this.items.find((item) => item.id === this.selectedId) || null;
  }

  select(id) {
    this.selectedId = id || null;
    this.onSelectionChange(this.getSelected());
  }

  setFontSizeForSelected(newSize) {
    const item = this.getSelected();
    if (!item) return;
    item.fontSize = Math.max(12, Math.min(240, Math.round(newSize)));
    this.onChange(this.items);
  }

  updateTextContent(id, newText) {
    const item = this.items.find((t) => t.id === id);
    if (!item) return;
    if (!newText.trim()) {
      this.deleteById(id);
      return;
    }
    item.text = newText;
    this.onChange(this.items);
  }

  deleteSelected() {
    if (!this.selectedId) return;
    this.deleteById(this.selectedId);
  }

  deleteById(id) {
    this.items = this.items.filter((t) => t.id !== id);
    if (this.selectedId === id) {
      this.select(null);
    }
    this.onChange(this.items);
  }

  getBounds(item) {
    this.ctx.save();
    this.ctx.font = `600 ${item.fontSize}px ${item.fontFamily}`;
    const lines = item.text.split("\n");
    const lineHeight = item.fontSize * 1.25;
    let maxWidth = 0;

    for (const line of lines) {
      const w = this.ctx.measureText(line).width;
      if (w > maxWidth) maxWidth = w;
    }
    this.ctx.restore();

    const padding = 6;
    return {
      left: item.x - padding,
      top: item.y - padding,
      width: Math.max(24, maxWidth + padding * 2),
      height: Math.max(lineHeight, lines.length * lineHeight + padding * 2),
      lineHeight
    };
  }

  getHandles(bounds) {
    return {
      nw: { x: bounds.left, y: bounds.top },
      ne: { x: bounds.left + bounds.width, y: bounds.top },
      sw: { x: bounds.left, y: bounds.top + bounds.height },
      se: { x: bounds.left + bounds.width, y: bounds.top + bounds.height }
    };
  }

  hitTestHandle(x, y, handleRadius = 9) {
    const selected = this.getSelected();
    if (!selected) return null;

    const bounds = this.getBounds(selected);
    const handles = this.getHandles(bounds);

    for (const [corner, pt] of Object.entries(handles)) {
      const dist = Math.hypot(x - pt.x, y - pt.y);
      if (dist <= handleRadius) {
        return corner;
      }
    }
    return null;
  }

  hitTestText(x, y) {
    // Search top-most (last drawn) text first
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      const b = this.getBounds(item);
      if (x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + b.height) {
        return item;
      }
    }
    return null;
  }

  onPointerDown(x, y) {
    // 1. Check if user grabbed a resize handle on the currently selected text
    const corner = this.hitTestHandle(x, y);
    const selected = this.getSelected();
    if (corner && selected) {
      this.activeAction = "resize";
      this.resizeCorner = corner;
      this.startPoint = { x, y };
      this.initialItemState = { ...selected };
      return true;
    }

    // 2. Otherwise check if user clicked on any text item
    const hit = this.hitTestText(x, y);
    if (hit) {
      this.select(hit.id);
      this.activeAction = "drag";
      this.startPoint = { x, y };
      this.initialItemState = { ...hit };
      return true;
    }

    // 3. Clicked empty space: deselect
    this.select(null);
    this.activeAction = null;
    return false;
  }

  onPointerMove(x, y) {
    if (!this.activeAction || !this.initialItemState) return false;
    const item = this.items.find((t) => t.id === this.initialItemState.id);
    if (!item) return false;

    const dx = x - this.startPoint.x;
    const dy = y - this.startPoint.y;

    if (this.activeAction === "drag") {
      item.x = this.initialItemState.x + dx;
      item.y = this.initialItemState.y + dy;
      this.onChange(this.items);
      return true;
    }

    if (this.activeAction === "resize") {
      // Scale font size based on drag distance from start
      const delta =
        this.resizeCorner === "se" || this.resizeCorner === "ne"
          ? dx
          : -dx;
      const scaleFactor = 1 + delta / 140;
      const nextSize = Math.max(
        12,
        Math.min(240, Math.round(this.initialItemState.fontSize * scaleFactor))
      );

      const oldBounds = this.getBounds(this.initialItemState);
      item.fontSize = nextSize;
      const newBounds = this.getBounds(item);

      // Keep anchored corner steady when resizing from left or top corners
      if (this.resizeCorner === "nw" || this.resizeCorner === "sw") {
        item.x = this.initialItemState.x + (oldBounds.width - newBounds.width);
      }
      if (this.resizeCorner === "nw" || this.resizeCorner === "ne") {
        item.y = this.initialItemState.y + (oldBounds.height - newBounds.height);
      }

      this.onChange(this.items);
      this.onSelectionChange(item);
      return true;
    }

    return false;
  }

  onPointerUp() {
    const hadAction = Boolean(this.activeAction);
    this.activeAction = null;
    this.resizeCorner = null;
    this.initialItemState = null;
    return hadAction;
  }

  drawAll() {
    for (const item of this.items) {
      const bounds = this.getBounds(item);

      this.ctx.save();
      this.ctx.font = `600 ${item.fontSize}px ${item.fontFamily}`;
      this.ctx.fillStyle = item.color;
      this.ctx.textBaseline = "top";

      const lines = item.text.split("\n");
      lines.forEach((line, idx) => {
        this.ctx.fillText(line, item.x, item.y + idx * bounds.lineHeight);
      });

      // Draw selection box + corner resize handles if selected
      if (item.id === this.selectedId) {
        this.ctx.strokeStyle = this.handleColor;
        this.ctx.lineWidth = 1.5;
        this.ctx.setLineDash([5, 4]);
        this.ctx.strokeRect(bounds.left, bounds.top, bounds.width, bounds.height);
        this.ctx.setLineDash([]);

        const handles = this.getHandles(bounds);
        for (const pt of Object.values(handles)) {
          this.ctx.beginPath();
          this.ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
          this.ctx.fillStyle = "#0B0D12";
          this.ctx.fill();
          this.ctx.lineWidth = 2;
          this.ctx.strokeStyle = this.handleColor;
          this.ctx.stroke();
        }
      }

      this.ctx.restore();
    }
  }
}
