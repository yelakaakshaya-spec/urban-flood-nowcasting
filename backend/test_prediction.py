
from prediction import calculate_flood_risk

# Test with our Hyderabad sample data
result = calculate_flood_risk(
    rainfall=85,
    drainage_capacity=40,
    condition="Needs monitoring"
)

print("Flood Risk Prediction")
print("---------------------")
print("Risk Level:", result["risk_level"])
print("Score:", result["score"])
print("Reasons:")

for reason in result["reasons"]:
    print("-", reason)
