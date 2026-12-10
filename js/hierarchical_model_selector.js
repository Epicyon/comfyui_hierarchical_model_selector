import { app } from "../../scripts/app.js";

const NODE_CLASS = "HierarchicalModelSelector";
const nodeStates = new WeakMap();

function makeElement(tag, text, styles = {}) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  Object.assign(element.style, styles);
  return element;
}

function makeTree(values) {
  const root = { directories: new Map(), files: [] };

  for (const rawValue of values) {
    if (typeof rawValue !== "string" || rawValue.length === 0) continue;
    const parts = rawValue.replace(/\\/g, "/").split("/").filter(Boolean);
    if (parts.length === 0) continue;

    let node = root;
    for (const directory of parts.slice(0, -1)) {
      if (!node.directories.has(directory)) {
        node.directories.set(directory, { directories: new Map(), files: [] });
      }
      node = node.directories.get(directory);
    }
    node.files.push({ name: parts.at(-1), value: rawValue });
  }

  return root;
}

function sortedEntries(entries) {
  return [...entries].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
}

function readRows(widget) {
  const rows = JSON.parse(widget.value);
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("At least one model row is required.");
  }

  let enabledCount = 0;
  for (const [index, row] of rows.entries()) {
    if (
      !row ||
      typeof row !== "object" ||
      typeof row.model !== "string" ||
      typeof row.enabled !== "boolean"
    ) {
      throw new Error(`Saved model row ${index + 1} is invalid.`);
    }
    if (row.enabled) enabledCount += 1;
  }
  if (enabledCount > 1) {
    throw new Error("Only one model row may be enabled at a time.");
  }

  return rows;
}

function openModelFlyout(node, tree, anchor, onSelect) {
  const menus = [];
  const flyoutWidth = "max-content";
  const isInsideNode = (event) => {
    const canvas = node.graph?.list_of_graphcanvas?.[0];
    if (
      !canvas?.canvas ||
      typeof canvas.convertEventToCanvasOffset !== "function" ||
      typeof node.isPointInside !== "function"
    ) {
      return false;
    }

    const bounds = canvas.canvas.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    ) {
      return false;
    }

    const [x, y] = canvas.convertEventToCanvasOffset(event);
    return node.isPointInside(x, y);
  };
  const onPointerDown = (event) => {
    if (
      anchor.contains(event.target) ||
      menus.some((menu) => menu.contains(event.target)) ||
      isInsideNode(event)
    ) {
      return;
    }
    close();
  };
  const onKeyDown = (event) => {
    if (event.key === "Escape") close();
  };

  function close() {
    while (menus.length > 0) menus.pop().remove();
    document.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("keydown", onKeyDown);
  }

  function renderLevel(treeNode, anchorRect, level) {
    while (menus.length > level) menus.pop().remove();

    const menu = makeElement("div", undefined, {
      position: "fixed",
      zIndex: "11001",
      width: `${flyoutWidth}`,
      maxHeight: "min(60vh, 480px)",
      overflow: "auto",
      padding: "5px",
      boxSizing: "border-box",
      border: "1px solid var(--border-color, #555)",
      borderRadius: "6px",
      color: "var(--input-text, #eee)",
      background: "var(--comfy-menu-bg, #252525)",
      boxShadow: "0 6px 24px rgba(0, 0, 0, 0.4)",
    });
    const width = flyoutWidth;
    let left = level === 0 ? anchorRect.left : anchorRect.right + 3;
    if (left + width > window.innerWidth) {
      left = Math.max(8, anchorRect.left - width - (level === 0 ? 0 : 3));
    }
    const top = level === 0 ? anchorRect.bottom + 3 : anchorRect.top;
    menu.style.left = `${Math.max(8, left)}px`;
    menu.style.top = `${Math.min(top, window.innerHeight - 300)}px`;

    for (const directory of sortedEntries(treeNode.directories.keys())) {
      const button = makeElement("button", `${directory}/  ›`, {
        display: "block",
        width: "100%",
        padding: "7px 9px",
        border: "0",
        textAlign: "left",
        color: "inherit",
        background: "transparent",
        cursor: "pointer",
      });
      const openChild = () => {
        renderLevel(
          treeNode.directories.get(directory),
          button.getBoundingClientRect(),
          level + 1,
        );
      };
      button.addEventListener("mouseenter", openChild);
      button.addEventListener("click", openChild);
      menu.append(button);
    }

    for (const file of [...treeNode.files].sort((a, b) => a.name.localeCompare(b.name))) {
      const button = makeElement("button", file.name, {
        display: "flex",
        flex_direction: "row",
        width: "100%",
        padding: "6px 8px",
        border: "1px solid",
        textAlign: "left",
        color: "inherit",
        background: "transparent",
        cursor: "pointer",
      });
      button.addEventListener("click", () => {
        onSelect(file.value);
        close();
      });
      menu.append(button);
    }

    if (treeNode.directories.size === 0 && treeNode.files.length === 0) {
      menu.append(makeElement("div", "No available diffusion models.", {
        padding: "7px 9px",
        fontSize: "12px",
        opacity: "0.75",
      }));
    }

    menus.push(menu);
    document.body.append(menu);
  }

  renderLevel(tree, anchor.getBoundingClientRect(), 0);
  document.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("keydown", onKeyDown);
  return close;
}

function resizeNode(node, state) {
  if (
    !state.initialSizeApplied &&
    typeof node.computeSize === "function" &&
    typeof node.setSize === "function"
  ) {
    const size = node.computeSize();
    node.setSize([size[0] * 2, size[1]]);
    state.initialSizeApplied = true;
  }
  node.setDirtyCanvas?.(true, true);
}

function updateRows(node, state, rows) {
  state.rowsWidget.value = JSON.stringify(rows);
  state.rowsWidget.callback?.(state.rowsWidget.value);
  renderRows(node, state);
}

function renderRows(node, state) {
  state.activeFlyoutClose?.();
  state.activeFlyoutClose = undefined;
  state.container.replaceChildren();

  let rows;
  try {
    rows = readRows(state.rowsWidget);
  } catch (error) {
    const message = makeElement("div", `Model row data is invalid: ${error.message}`, {
      color: "#f88",
      fontSize: "12px",
      padding: "6px 2px",
    });
    const reset = makeElement("button", "Reset rows", {
      width: "100%",
      minHeight: "34px",
      cursor: "pointer",
    });
    reset.addEventListener("click", () => {
      updateRows(node, state, [{ model: state.firstModel, enabled: true }]);
    });
    state.container.append(message, reset);
    resizeNode(node, state);
    requestAnimationFrame(() => resizeNode(node, state));
    return;
  }

  for (const [index, row] of rows.entries()) {
    const line = makeElement("div", undefined, {
      display: "grid",
      gridTemplateColumns: "minmax(0, 1fr) 58px 32px",
      alignItems: "center",
      gap: "6px",
      minWidth: "0",
    });
    const modelButton = makeElement("button", row.model || "Choose diffusion model...", {
      display: "block",
      width: "100%",
      minWidth: "0",
      height: "auto",
      minHeight: "34px",
      overflow: "visible",
      padding: "0 9px",
      boxSizing: "border-box",
      border: "1px solid var(--border-color, #555)",
      borderRadius: "5px",
      color: "var(--input-text, #eee)",
      background: "var(--comfy-input-bg, #303030)",
      textAlign: "left",
      overflowWrap: "anywhere",
      whiteSpace: "normal",
      cursor: "pointer",
    });
    modelButton.title = row.model || "Choose diffusion model";

    const toggle = makeElement("button", row.enabled ? "ON" : "OFF", {
      width: "58px",
      height: "34px",
      padding: "0 5px",
      boxSizing: "border-box",
      border: "1px solid var(--border-color, #555)",
      borderRadius: "5px",
      color: row.enabled ? "#fff" : "var(--input-text, #ddd)",
      background: row.enabled ? "#387849" : "var(--comfy-input-bg, #303030)",
      fontSize: "11px",
      fontWeight: "bold",
      cursor: "pointer",
    });
    toggle.setAttribute("aria-pressed", String(row.enabled));

    const remove = makeElement("button", "X", {
      width: "32px",
      height: "34px",
      padding: "0",
      border: "1px solid var(--border-color, #555)",
      borderRadius: "5px",
      color: "var(--input-text, #ddd)",
      background: "var(--comfy-input-bg, #303030)",
      cursor: rows.length > 1 ? "pointer" : "not-allowed",
      opacity: rows.length > 1 ? "1" : "0.45",
    });
    remove.title = rows.length > 1 ? "Remove row" : "At least one row is required";
    remove.disabled = rows.length <= 1;

    modelButton.addEventListener("click", () => {
      state.activeFlyoutClose?.();
      const selectedElsewhere = new Set(
        rows
          .filter((item, rowIndex) => rowIndex !== index)
          .map((item) => item.model),
      );
      state.activeFlyoutClose = openModelFlyout(
        node,
        makeTree(state.catalogValues.filter((value) => !selectedElsewhere.has(value))),
        modelButton,
        (model) => {
          rows[index].model = model;
          updateRows(node, state, rows);
        },
      );
    });
    toggle.addEventListener("click", () => {
      const enable = !rows[index].enabled;
      rows.forEach((item, rowIndex) => {
        item.enabled = enable && rowIndex === index;
      });
      updateRows(node, state, rows);
    });
    remove.addEventListener("click", () => {
      if (rows.length <= 1) return;
      rows.splice(index, 1);
      updateRows(node, state, rows);
    });

    line.append(modelButton, toggle, remove);
    state.container.append(line);
  }

  const add = makeElement("button", "+  Add row", {
    width: "100%",
    minHeight: "34px",
    marginTop: "2px",
    border: "1px dashed var(--border-color, #666)",
    borderRadius: "5px",
    color: "var(--input-text, #ddd)",
    background: "transparent",
    cursor: "pointer",
  });
  add.addEventListener("click", () => {
    rows.push({ model: state.firstModel, enabled: false });
    updateRows(node, state, rows);
  });
  state.container.append(add);
  resizeNode(node, state);
  requestAnimationFrame(() => resizeNode(node, state));
}

function initializeNode(node) {
  let state = nodeStates.get(node);
  if (!state) {
    const catalogWidget = node.widgets?.find((widget) => widget.name === "model_catalog");
    const rowsWidget = node.widgets?.find((widget) => widget.name === "rows_json");
    if (!catalogWidget || !rowsWidget) {
      console.error("Hierarchical Model Selector: required row-state widgets were not found.");
      return;
    }
    const values = catalogWidget.options?.values;
    if (!Array.isArray(values)) {
      console.error("Hierarchical Model Selector: diffusion model combo values are unavailable.");
      return;
    }

    catalogWidget.hidden = true;
    rowsWidget.hidden = true;
    const container = makeElement("div", undefined, {
      display: "grid",
      width: "100%",
      minWidth: "0",
      gap: "6px",
      padding: "3px 0",
      boxSizing: "border-box",
    });
    state = {
      catalogValues: values,
      firstModel: values.find((value) => typeof value === "string" && value) ?? "",
      rowsWidget,
      container,
      activeFlyoutClose: undefined,
    };
    state.domWidget = node.addDOMWidget("model_rows_ui", "custom", container, {
      hideOnZoom: false,
      getHeight: () => Math.max(42, container.scrollHeight),
      getMinHeight: () => Math.max(42, container.scrollHeight),
    });
    state.domWidget.serialize = false;
    nodeStates.set(node, state);
  }

  renderRows(node, state);
}

app.registerExtension({
  name: "comfyui.hierarchical-model-selector",
  nodeCreated(node) {
    if (node.comfyClass === NODE_CLASS) initializeNode(node);
  },
  loadedGraphNode(node) {
    if (node?.comfyClass === NODE_CLASS) initializeNode(node);
  },
});
