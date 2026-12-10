# Hierarchical Model Selector instructions

## Project purpose

- This repository is a small ComfyUI custom-node pack.
- Preserve the V1 custom-node contract currently used by `HierarchicalModelSelector`.
- Do not migrate to newer node APIs, add dependencies, or change unrelated code unless the request explicitly requires it.
- Keep the runtime target compatible with a local or pinned ComfyUI installation. Verify volatile ComfyUI APIs against that installation or a matching checkout before changing frontend hooks, node schemas, or imports.

## Key files

- `nodes.py`: ComfyUI node definitions and backend validation.
- `__init__.py`: node registration and the `WEB_DIRECTORY` frontend entry point.
- `js/hierarchical_model_selector.js`: browser UI and workflow-state bridge.
- `tests/test_nodes.py`: focused backend and state-contract tests.
- `README.md` and `ARCHITECTURE.md`: user behavior and component/state flow. Update these when public behavior or architecture changes.

## Backend rules

- `HierarchicalModelSelector` reads and validates names from the `diffusion_models` folder registry.
- Preserve exact registered filenames, including nested and Windows-style paths. Do not normalize a selected filename before returning it.
- `rows_json` is the source of row state and must remain a JSON array of objects shaped as `{"model": string, "enabled": boolean}`.
- At least one row is required, at most one row may be enabled, and no enabled row returns `""`.
- Revalidate enabled selections against the live `diffusion_models` registry during execution.
- `model_catalog` is UI/catalog metadata. Do not use it as the authority for execution availability.
- Keep dynamic input handling compatible with frontend-created widgets.
- Raise clear `ValueError` messages for invalid row state or unavailable models.
- Do not change `UNETLoader` or `CheckpointSelector` unless the task explicitly includes those nodes.

## Frontend rules

- Keep the hidden `model_catalog` and `rows_json` widgets synchronized with the visible `model_rows_ui` DOM widget.
- Verify `nodeCreated` and `loadedGraphNode` behavior against the target ComfyUI frontend version before changing extension hooks or widget internals.
- Preserve row behavior: exactly one active row, disabling the active row leaves no selection, the final row cannot be removed, and new rows start disabled.
- Use the exact filename value returned by the backend catalog; do not derive or rewrite model names from display text.
- Keep DOM cleanup and flyout event cleanup correct. Test with multiple nodes and when the graph is loaded.
- Preserve API/workflow serialization; the hidden `rows_json` widget must remain the data bridge.

## Testing

- Add focused `unittest` cases for backend behavior in `tests/test_nodes.py`.
- Cover invalid JSON, empty arrays, malformed rows, multiple enabled rows, removed models, exact filename preservation, and default-row behavior.
- Run tests only in a Python environment where the target ComfyUI `folder_paths` module is importable. From the parent `custom_nodes` directory, use:

  ```powershell
  python -m unittest comfyui_hierarchical_model_selector.tests.test_nodes
  ```

- A test run that fails because `folder_paths` or another ComfyUI module is unavailable is an environment limitation, not a passing result.
- Also run a JavaScript syntax check when changing the extension, for example:

  ```powershell
  node --check js/hierarchical_model_selector.js
  ```

- For substantial backend or frontend changes, load the pack in the target ComfyUI installation and verify registration plus a representative workflow connected to `UNETLoader`.

## Change discipline

- Read the surrounding implementation and existing tests before editing.
- Make surgical changes; preserve existing names, filenames, registration keys, and state shape unless the requirement explicitly changes them.
- Update tests and directly related documentation in the same change.
- Report live registration, browser, or workflow checks that could not be performed.
