import json
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from comfyui_hierarchical_model_selector.nodes import (
    HierarchicalModelSelector,
    _model_choices,
)
try:
    from nodes import UNETLoader
except ModuleNotFoundError:
    import folder_paths

    class UNETLoader:
        @classmethod
        def INPUT_TYPES(cls):
            return {
                "required": {
                    "unet_name": (
                        folder_paths.get_filename_list("diffusion_models"),
                    )
                }
            }


class HierarchicalModelSelectorTests(unittest.TestCase):
    def test_model_choices_only_include_diffusion_models(self):
        folders = SimpleNamespace(
            get_filename_list=lambda category: (
                ["z.safetensors", "nested\\model.safetensors", "z.safetensors"]
                if category == "diffusion_models"
                else ["not-used.safetensors"]
            ),
        )

        self.assertEqual(
            _model_choices(folders),
            [
                "z.safetensors",
                "nested\\model.safetensors",
            ],
        )

    def test_empty_model_catalog_exposes_an_empty_combo_choice(self):
        class EmptyFolderPaths:
            @staticmethod
            def get_filename_list(_category):
                return []

        with patch.dict(sys.modules, {"folder_paths": EmptyFolderPaths}):
            self.assertEqual(
                HierarchicalModelSelector.INPUT_TYPES(),
                {
                    "required": {
                        "model_catalog": ([""],),
                        "rows_json": (
                            "STRING",
                            {
                                "default": '[{"model":"","enabled":true}]',
                                "multiline": False,
                            },
                        ),
                    },
                    "optional": {},
                },
            )

    def test_selector_returns_the_enabled_diffusion_model(self):
        selected = "realistic/model.safetensors"
        folder_paths = SimpleNamespace(
            get_filename_list=lambda _category: [selected, "unused.safetensors"]
        )
        with patch.dict(sys.modules, {"folder_paths": folder_paths}):
            self.assertEqual(
                HierarchicalModelSelector().select_model(
                    selected,
                    json.dumps(
                        [
                            {"model": "other.safetensors", "enabled": False},
                            {"model": selected, "enabled": True},
                        ]
                    ),
                ),
                (selected,),
            )

    def test_selector_preserves_exact_registered_filename(self):
        selected = "nested\\model.safetensors"
        folder_paths = SimpleNamespace(
            get_filename_list=lambda _category: [selected]
        )
        with patch.dict(sys.modules, {"folder_paths": folder_paths}):
            self.assertEqual(
                HierarchicalModelSelector().select_model(
                    selected,
                    json.dumps([{"model": selected, "enabled": True}]),
                ),
                (selected,),
            )

    def test_selector_returns_empty_when_no_row_is_enabled(self):
        folder_paths = SimpleNamespace(get_filename_list=lambda _category: [])
        with patch.dict(sys.modules, {"folder_paths": folder_paths}):
            self.assertEqual(
                HierarchicalModelSelector().select_model(
                    "",
                    '[{"model":"model.safetensors","enabled":false}]',
                ),
                ("",),
            )

    def test_selector_rejects_multiple_enabled_rows(self):
        folder_paths = SimpleNamespace(get_filename_list=lambda _category: [])
        with patch.dict(sys.modules, {"folder_paths": folder_paths}):
            with self.assertRaisesRegex(ValueError, "Only one model row"):
                HierarchicalModelSelector().select_model(
                    "",
                    '[{"model":"a.safetensors","enabled":true},'
                    '{"model":"b.safetensors","enabled":true}]',
                )

    def test_selector_rejects_a_model_removed_from_diffusion_models(self):
        folder_paths = SimpleNamespace(get_filename_list=lambda _category: [])
        with patch.dict(sys.modules, {"folder_paths": folder_paths}):
            with self.assertRaisesRegex(ValueError, "not available"):
                HierarchicalModelSelector().select_model(
                    "",
                    '[{"model":"removed.safetensors","enabled":true}]',
                )

    def test_selector_rejects_invalid_rows_json(self):
        folder_paths = SimpleNamespace(get_filename_list=lambda _category: [])
        with patch.dict(sys.modules, {"folder_paths": folder_paths}):
            with self.assertRaisesRegex(ValueError, "valid JSON"):
                HierarchicalModelSelector().select_model("", "not-json")

    def test_selector_rejects_empty_rows(self):
        folder_paths = SimpleNamespace(get_filename_list=lambda _category: [])
        with patch.dict(sys.modules, {"folder_paths": folder_paths}):
            with self.assertRaisesRegex(ValueError, "At least one model row"):
                HierarchicalModelSelector().select_model("", "[]")

    def test_output_type_matches_unet_loader_combo_choices(self):
        self.assertEqual(
            HierarchicalModelSelector.RETURN_TYPES,
            (UNETLoader.INPUT_TYPES()["required"]["unet_name"][0],),
        )

    def test_default_row_uses_first_diffusion_model_encountered(self):
        folder_paths = SimpleNamespace(
            get_filename_list=lambda _category: ["first.safetensors", "second.safetensors"]
        )
        with patch.dict(sys.modules, {"folder_paths": folder_paths}):
            inputs = HierarchicalModelSelector.INPUT_TYPES()["required"]
            self.assertEqual(
                inputs["rows_json"][1]["default"],
                '[{"model":"first.safetensors","enabled":true}]',
            )
            self.assertEqual(
                inputs["model_catalog"][0],
                ["first.safetensors", "second.safetensors"],
            )

    def test_frontend_row_widgets_are_accepted_as_dynamic_inputs(self):
        folder_paths = SimpleNamespace(get_filename_list=lambda _category: [])
        with patch.dict(sys.modules, {"folder_paths": folder_paths}):
            optional = HierarchicalModelSelector.INPUT_TYPES()["optional"]
            self.assertIn("row_123_model", optional)
            self.assertEqual(optional["model_rows_ui"], ("STRING", {}))


if __name__ == "__main__":
    unittest.main()
