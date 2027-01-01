"""The record kinds and each kind's detail fields (the single source of truth for validation).

The frontend mirror is frontend/src/lib/kinds.ts; keep both in sync (snake_case names).

A field spec is a tuple:
  ("text", max_len)         free text
  ("enum", (values...))     one of the listed values
  ("int", low, high)        whole number
  ("num", low, high)        decimal number
  ("bool",)                 true / false
  ("date",)                 YYYY-MM-DD
  ("multi", (values...))    a list of values from the set
"""

NEXT_DUE = {
    "next_due_mileage": ("int", 0, 2_000_000),
    "next_due_date": ("date",),
}

KINDS: dict[str, dict] = {
    "oil_change": {
        "label": "Oil change",
        "fields": {
            "oil_type": ("enum", ("conventional", "synthetic_blend", "full_synthetic")),
            "oil_weight": ("text", 20),
            "quarts": ("num", 0, 50),
            "filter_brand_part": ("text", 100),
            **NEXT_DUE,
        },
    },
    "tire_rotation": {
        "label": "Tire rotation",
        "fields": {
            "pattern": ("enum", ("front_to_back", "x_pattern", "rearward_cross", "side_to_side", "other")),
            "balanced": ("bool",),
            **NEXT_DUE,
        },
    },
    "tire_tread": {
        "label": "Tire tread",
        "work_optional": True,
        "fields": {
            "lf": ("num", 0, 20),
            "rf": ("num", 0, 20),
            "lr": ("num", 0, 20),
            "rr": ("num", 0, 20),
            "spare": ("num", 0, 20),
        },
        # At least one of these must be given.
        "one_of": ("lf", "rf", "lr", "rr"),
    },
    "atf": {
        "label": "Transmission fluid",
        "fields": {
            "fluid_type": ("text", 100),
            "method": ("enum", ("drain_and_fill", "flush", "pan_drop_and_filter")),
            "quarts": ("num", 0, 50),
            **NEXT_DUE,
        },
    },
    "rear_diff": {
        "label": "Rear differential fluid",
        "fields": {
            "fluid_type": ("text", 100),
            "amount": ("num", 0, 100),
            "unit": ("enum", ("quarts", "ounces")),
            **NEXT_DUE,
        },
    },
    "air_filter": {
        "label": "Engine air filter",
        "fields": {"brand_part": ("text", 100), **NEXT_DUE},
    },
    "cabin_air_filter": {
        "label": "Cabin air filter",
        "fields": {"brand_part": ("text", 100), **NEXT_DUE},
    },
    "battery": {
        "label": "Battery",
        "fields": {
            "brand": ("text", 100),
            "group_size": ("text", 20),
            "cca": ("int", 0, 3000),
            "position": ("enum", ("main", "auxiliary", "other")),
            "warranty_months": ("int", 0, 240),
            "purchase_source": ("text", 100),
        },
    },
    "wipers": {
        "label": "Wiper blades",
        "fields": {
            "positions": ("multi", ("driver", "passenger", "rear")),
            "brand": ("text", 100),
            "size_driver_in": ("num", 0, 50),
            "size_passenger_in": ("num", 0, 50),
            "size_rear_in": ("num", 0, 50),
        },
        "required": ("positions",),
    },
    "brakes": {
        "label": "Brake pads and rotors",
        "fields": {
            "axle": ("enum", ("front", "rear", "both")),
            "pads": ("enum", ("replaced", "inspected", "none")),
            "rotors": ("enum", ("replaced", "resurfaced", "inspected", "none")),
            "pad_thickness_before_mm": ("num", 0, 30),
            "pad_thickness_after_mm": ("num", 0, 30),
            "brake_fluid_flushed": ("bool",),
            "parts_brand": ("text", 100),
        },
        "required": ("axle",),
    },
    "repair": {
        "label": "Repair",
        "fields": {
            "title": ("text", 100),
            "category": ("enum", ("engine", "transmission", "brakes", "suspension", "electrical",
                                  "cooling", "exhaust", "body", "other")),
            "warranty_months": ("int", 0, 240),
            "covered_by_warranty": ("bool",),
        },
        "required": ("title",),
    },
}

# Fields every kind has (validated in records.py).
COMMON_TEXT = {"work_completed": 2000, "performed_by": 100, "notes": 2000}
MONEY_FIELDS = ("cost_cents", "parts_cost_cents", "labor_cost_cents", "tax_cents")
MAX_MONEY_CENTS = 100_000_000  # $1,000,000.00
MAX_MILEAGE = 2_000_000
