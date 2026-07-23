# config/plans.py
PLANS = {
    "FREE": {
        "name": "Free",
        "stripe_price_id": None,
        "monthly_price_eur": 0,
        "max_employees": 5,
        "max_locations": 1,
        "features": {
            "time_clock": True,
            "shift_scheduling": True,
            "datev_export": False,
            "arbzg_compliance_alerts": False,
            "task_manager": False,
            "ai_insights": False,
        },
    },
    "STARTER": {
        "name": "Starter",
        "stripe_price_id": "price_starter_monthly_id",  # Env variable target
        "monthly_price_eur": 39,
        "max_employees": 25,
        "max_locations": 1,
        "features": {
            "time_clock": True,
            "shift_scheduling": True,
            "datev_export": True,
            "arbzg_compliance_alerts": True,
            "task_manager": False,
            "ai_insights": False,
        },
    },
    "PREMIUM": {
        "name": "Premium",
        "stripe_price_id": "price_premium_monthly_id",  # Env variable target
        "monthly_price_eur": 89,
        "max_employees": 999,
        "max_locations": 5,
        "features": {
            "time_clock": True,
            "shift_scheduling": True,
            "datev_export": True,
            "arbzg_compliance_alerts": True,
            "task_manager": True,
            "ai_insights": True,
        },
    },
}