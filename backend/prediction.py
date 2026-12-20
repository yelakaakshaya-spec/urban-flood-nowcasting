
def calculate_flood_risk(rainfall, drainage_capacity, condition):
    """
    Prototype rule-based flood-risk calculation.
    drainage_capacity is treated as a percentage score (0-100).
    """

    score = 0
    reasons = []

    # Rainfall assessment
    if rainfall >= 60:
        score += 2
        reasons.append("Heavy rainfall")
    elif rainfall >= 30:
        score += 1
        reasons.append("Moderate rainfall")
    else:
        reasons.append("Low rainfall")

    # Drainage capacity assessment
    if drainage_capacity < 40:
        score += 2
        reasons.append("Low drainage capacity")
    elif drainage_capacity < 70:
        score += 1
        reasons.append("Moderate drainage capacity")
    else:
        reasons.append("Adequate drainage capacity")

    # Drainage condition assessment
    if condition and condition.lower() in ["blocked", "poor"]:
        score += 2
        reasons.append("Poor drainage condition")
    elif condition and condition.lower() in ["needs monitoring"]:
        score += 1
        reasons.append("Drainage needs monitoring")

    # Final risk level
    if score >= 4:
        risk_level = "High"
    elif score >= 2:
        risk_level = "Medium"
    else:
        risk_level = "Low"

    return {
        "risk_level": risk_level,
        "score": score,
        "reasons": reasons
    }
