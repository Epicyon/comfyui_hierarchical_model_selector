from .nodes import HierarchicalModelSelector

NODE_CLASS_MAPPINGS = {
    "HierarchicalModelSelector": HierarchicalModelSelector,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "HierarchicalModelSelector": "Hierarchical Model Selector",
}

WEB_DIRECTORY = "./js"

__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
