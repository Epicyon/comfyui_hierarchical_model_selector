import json
import folder_paths
import torch
import comfy.sd


class _DynamicInputs(dict):
    def __contains__(self, _key):
        return True

    def __missing__(self, _key):
        return ("STRING", {})


def _model_choices(folder_paths_module):
    choices = []
    seen = set()
    for filename in folder_paths_module.get_filename_list("diffusion_models"):
        if filename and filename not in seen:
            choices.append(filename)
            seen.add(filename)
    return choices


def _active_model(rows_json, choices):
    try:
        rows = json.loads(rows_json)
    except (json.JSONDecodeError, TypeError) as error:
        raise ValueError("Model rows must be valid JSON.") from error

    if not isinstance(rows, list):
        raise ValueError("Model rows must be a JSON array.")
    if not rows:
        raise ValueError("At least one model row is required.")

    active_models = []
    for index, row in enumerate(rows):
        if not isinstance(row, dict):
            raise ValueError(f"Model row {index + 1} must be an object.")
        if not isinstance(row.get("model"), str) or not isinstance(
            row.get("enabled"), bool
        ):
            raise ValueError(
                f"Model row {index + 1} must contain a string model and boolean enabled value."
            )
        if row["enabled"]:
            active_models.append(row["model"])

    if len(active_models) > 1:
        raise ValueError("Only one model row may be enabled at a time.")
    if not active_models or not active_models[0]:
        return ""
    if active_models[0] not in choices:
        raise ValueError(
            f"Selected diffusion model is not available: {active_models[0]}"
        )
    return active_models[0]

class HierarchicalModelSelector:
    RETURN_TYPES = (folder_paths.get_filename_list("diffusion_models"),)
    RETURN_NAMES = ("unet_name",)
    FUNCTION = "select_model"
    CATEGORY = "utils/model"

    @classmethod
    def INPUT_TYPES(cls):
        import folder_paths
        choices = _model_choices(folder_paths)
        default_rows = json.dumps(
            [{"model": choices[0] if choices else "", "enabled": True}],
            separators=(",", ":"),
        )
        return {
            "required": {
                "model_catalog": (choices or [""],),
                "rows_json": (
                    "STRING",
                    {
                        "default": default_rows,
                        "multiline": False,
                    },
                ),
            },
            "optional": _DynamicInputs(),
        }


    def select_model(self, model_catalog, rows_json, **_dynamic_inputs):
        import folder_paths

        unet_name = _active_model(rows_json, _model_choices(folder_paths))
        return (unet_name,)

class UNETLoader:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": { "unet_name": (folder_paths.get_filename_list("diffusion_models"), ),
                              "weight_dtype": (["default", "fp8_e4m3fn", "fp8_e4m3fn_fast", "fp8_e5m2"], {"advanced": True})
                             }}
    RETURN_TYPES = ("MODEL",)
    FUNCTION = "load_unet"

    CATEGORY = "model/loaders"

    def load_unet(self, unet_name, weight_dtype):
        model_options = {}
        if weight_dtype == "fp8_e4m3fn":
            model_options["dtype"] = torch.float8_e4m3fn
        elif weight_dtype == "fp8_e4m3fn_fast":
            model_options["dtype"] = torch.float8_e4m3fn
            model_options["fp8_optimizations"] = True
        elif weight_dtype == "fp8_e5m2":
            model_options["dtype"] = torch.float8_e5m2

        unet_path = folder_paths.get_full_path_or_raise("diffusion_models", unet_name)
        model = comfy.sd.load_diffusion_model(unet_path, model_options=model_options)
        return (model,)


class CheckpointSelector:
    CATEGORY = 'ImageSaverTools/utils'
    RETURN_TYPES = (folder_paths.get_filename_list("checkpoints"),)
    RETURN_NAMES = ("ckpt_name",)
    FUNCTION = "get_names"

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"ckpt_name": (folder_paths.get_filename_list("checkpoints"), ),}}

    def get_names(self, ckpt_name):
        return (ckpt_name,)

