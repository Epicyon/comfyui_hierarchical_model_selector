# Hierarchical Model Selector Architecture

```mermaid
flowchart LR
    subgraph ComfyUI["ComfyUI Runtime"]
        Loader["Custom-node loader"]
        Folder["folder_paths\n(diffusion_models)"]
        Execution["Prompt executor"]
        UNET["UNETLoader\n(unet_name)"]
    end

    subgraph Pack["Hierarchical Model Selector Pack"]
        Init["__init__.py\nRegistration and WEB_DIRECTORY"]
        Backend["nodes.py\nHierarchicalModelSelector"]
        Frontend["js/hierarchical_model_selector.js\nBrowser extension"]
    end

    subgraph Browser["ComfyUI Frontend"]
        Node["LiteGraph node"]
        CatalogWidget["model_catalog widget\n(hidden)"]
        RowsWidget["rows_json widget\n(hidden)"]
        DOM["model_rows_ui DOM widget"]
    end

    Loader --> Init
    Init -->|"NODE_CLASS_MAPPINGS"| Backend
    Init -->|"WEB_DIRECTORY"| Frontend

    Folder -->|"registered diffusion-model filenames"| Backend
    Backend -->|"model_catalog and rows_json schema"| CatalogWidget
    Backend -->|"default and output type"| RowsWidget
    Frontend -->|"nodeCreated / loadedGraphNode"| Node
    Node --> CatalogWidget
    Node --> RowsWidget
    CatalogWidget -->|"available choices"| Frontend
    RowsWidget <-->|"JSON row state"| DOM
    DOM -->|"model choices, ON/OFF, add, remove"| Frontend

    Execution -->|"serialize prompt"| RowsWidget
    RowsWidget -->|"rows_json"| Backend
    Backend -->|"validate exactly one enabled row\nresolve exact registered filename"| Folder
    Backend -->|"unet_name string"| Execution
    Execution -->|"COMBO-compatible filename"| UNET
```

## Component Responsibilities

- `__init__.py` registers `HierarchicalModelSelector` and exposes the JavaScript extension directory.
- `nodes.py` owns the ComfyUI node contract and backend validation. It reads the `diffusion_models` registry and returns an exact filename or an empty string.
- `hierarchical_model_selector.js` owns the in-node user interface. It builds a directory/file flyout, maintains row state, and writes the state back to the hidden `rows_json` widget.
- ComfyUI's prompt executor serializes the hidden widget state for every queued workflow and sends it to `select_model()`.
- `UNETLoader` receives the backend result as its `unet_name` value; this node does not load model weights itself.

## Request and State Flow

```mermaid
sequenceDiagram
    participant Frontend as ComfyUI Frontend
    participant UI as Rows DOM Widget
    participant Widget as Hidden rows_json Widget
    participant Executor as Prompt Executor
    participant Backend as HierarchicalModelSelector
    participant Registry as diffusion_models Registry
    participant UNETLoader as UNETLoader

    Frontend->>Backend: Load node schema
    Backend->>Registry: get_filename_list("diffusion_models")
    Registry-->>Backend: registered filenames
    Backend-->>Frontend: model_catalog choices and rows_json default
    Frontend->>UI: build flyout and row controls

    loop User edits rows
        UI->>Widget: write JSON rows
        UI->>UI: render model, toggle, add, remove controls
    end

    Frontend->>Executor: Queue workflow
    Executor->>Backend: select_model(model_catalog, rows_json)
    Backend->>Registry: recheck exact selected filename
    Registry-->>Backend: available or unavailable
    Backend-->>Executor: selected filename or ""
    Executor-->>UNETLoader: unet_name
```
