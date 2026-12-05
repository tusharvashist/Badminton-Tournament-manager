import asyncio
from app.api.v1.tournaments import export_tournament_data

class MockRequest:
    headers = {}

async def test_exports():
    print("Testing Tournament Admin Exports...")
    slug = "15th-beast-mode-badminton-tournament"
    mock_req = MockRequest()

    # 1. Meals & Refreshments
    res1 = await export_tournament_data(slug=slug, export_type="tshirt_and_meals", format="csv", request=mock_req, db=None)
    csv1 = res1.body.decode("utf-8")
    assert "CATERING & MEAL INVENTORY REPORT" in csv1, "Missing header in catering export"
    assert "Packed Sports Lunch (Box)" in csv1, "Missing meal lines"
    assert "CONFIRMED PLAYERS MEAL BADGE LOG" in csv1, "Missing meal log"
    print("✓ Catering & Meal Summary CSV generated successfully.")

    # 2. Player and DOB Audit Sheet
    res2 = await export_tournament_data(slug=slug, export_type="player_audit", format="csv", request=mock_req, db=None)
    csv2 = res2.body.decode("utf-8")
    assert "PLAYER & DOB MATCH-DAY AUDIT SHEET" in csv2, "Missing header in player_audit export"
    assert "Official Age Cutoff Date" in csv2, "Missing cutoff date"
    assert "Match-Day ID Verified" in csv2, "Missing verification column"
    print("✓ Player & DOB Match-Day Audit Sheet CSV generated successfully.")

    # 3. Financial Reconciliation Sheet
    res3 = await export_tournament_data(slug=slug, export_type="financial", format="csv", request=mock_req, db=None)
    csv3 = res3.body.decode("utf-8")
    assert "FINANCIAL RECONCILIATION SHEET" in csv3, "Missing header in financial export"
    assert "12-Digit UTR Number" in csv3, "Missing UTR column"
    assert "FINANCIAL TOTALS" in csv3, "Missing totals"
    print("✓ Financial Reconciliation Sheet CSV generated successfully.")

    # 4. JSON Format check
    res4 = await export_tournament_data(slug=slug, export_type="financial", format="json", request=mock_req, db=None)
    assert res4["export_type"] == "financial", "JSON export type mismatch"
    assert "payments" in res4["data"], "JSON data missing payments"
    print("✓ JSON export format verified successfully.")

    print("✓ All 3 Admin Export Types Verified PASSED!")

if __name__ == "__main__":
    asyncio.run(test_exports())
