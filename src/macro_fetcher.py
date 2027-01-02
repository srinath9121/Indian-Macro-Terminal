"""Compatibility contracts for unvalidated legacy macro feeds.

These routes previously contained estimated values, undated observations and
insecure provider requests. Retain their shape, but never fabricate readings.
Re-enable a feed only after its publisher, units, period and reuse are verified.
"""


def unavailable(source, reason, *fields):
    return {"status": "UNAVAILABLE", "is_live": False, "source": source,
            "reason": reason, **{field: None for field in fields}}


class MacroFetcher:
    def fetch_gst_revenue(self):
        return unavailable("GSTN", "No verified, dated GST release is connected.",
                           "gross_crore", "net_crore", "yoy_pct", "month_label", "signal")

    def fetch_power_demand(self):
        return unavailable("Grid-India / Vidyut Pravah", "No verified, dated demand readings are connected.",
                           "peak_demand_gw", "peak_met_gw", "deficit_gw", "yoy_pct", "signal", "date")

    def fetch_monsoon_status(self):
        return unavailable("IMD", "No verified, dated rainfall statistics are connected.",
                           "active", "all_india_pct_of_normal", "departure_pct", "market_signal",
                           "districts_excess", "districts_deficient", "updated_date")

    def fetch_fii_derivative_positions(self):
        return unavailable("NSE", "No validated, authorised dated derivatives feed is connected.",
                           "index_futures_long", "index_futures_short", "long_short_ratio",
                           "signal", "net_contracts", "trend", "date")

    def fetch_max_pain(self):
        return unavailable("NSE", "Options expiry, quote time and complete open interest are not verified.",
                           "max_pain_strike", "spot_price", "distance_pct", "direction", "interpretation")
