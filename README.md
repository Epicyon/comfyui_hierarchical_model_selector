# Hierarchical Model Selector

A ComfyUI custom node that browses files registered under
`diffusion_models`, then returns the enabled row's exact model name as a
`COMBO` string.

All rows are displayed directly on the node. Each row has a model flyout
chooser, an on/off toggle, and a remove button; **Add row** creates another
row. Enabling one row disables every other row. Turning the active row off
leaves no active selection, and the final row cannot be removed. With no
enabled row, the node returns an empty string.

At least one row is always present. The initial row is enabled and populated
with the first choice returned by ComfyUI's `diffusion_models` folder registry.
New rows start disabled and use that first choice when available. The output
preserves the filename string from ComfyUI's diffusion-model registry, so it
can connect directly to the `unet_name` combo input of ComfyUI's `UNETLoader`.
It selects a model name; it does not load the model.

## Install

Copy this folder into `ComfyUI/custom_nodes/`, preserving the folder name, then
restart ComfyUI and refresh the browser.

No additional Python or JavaScript dependencies are required.

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for the component and execution flow diagrams.

## Compatibility and validation

The node uses ComfyUI's still-supported V1 custom-node schema and the
documented `nodeCreated` frontend extension hook. The live registration and
browser UI could not be exercised without a target ComfyUI installation.
