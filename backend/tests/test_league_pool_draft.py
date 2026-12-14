import uuid
import pytest
import pytest_asyncio


@pytest_asyncio.fixture
async def client(async_client):
    return async_client


@pytest.mark.asyncio
async def test_league_age_categories_creation_and_pool_size_validation(client, organizer_auth):
    tag = uuid.uuid4().hex[:6]

    # 1. AGE_CATEGORIES league tournament with custom category
    age_res = await client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"Age League {tag}",
            "slug": f"age-league-{tag}",
            "venue": "League Hall",
            "city": "Gurgaon",
            "start_date": "2027-11-01",
            "end_date": "2027-11-03",
            "registration_deadline": "2027-10-25T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["ageleague@upi"],
            "format": "LEAGUE",
            "league_mode": "AGE_CATEGORIES",
            "categories": [
                {
                    "code": "MS35+",
                    "name": "Men Singles 35+",
                    "event_type": "SINGLES",
                    "gender_rule": "MALE",
                    "min_individual_age": 35,
                    "entry_fee": 1500,
                    "min_entries_required": 4,
                }
            ],
        },
        headers=organizer_auth["headers"],
    )
    assert age_res.status_code == 201, age_res.text
    assert age_res.json()["format"] == "LEAGUE"
    assert age_res.json()["league_mode"] == "AGE_CATEGORIES"
    assert len(age_res.json()["categories"]) == 1

    # 2. Invalid pool_size (e.g., 5) rejected with 422/400
    bad_ps = await client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"Bad Pool {tag}",
            "slug": f"bad-pool-{tag}",
            "venue": "Hall",
            "city": "Delhi",
            "start_date": "2027-11-01",
            "end_date": "2027-11-03",
            "registration_deadline": "2027-10-25T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["bad@upi"],
            "format": "LEAGUE",
            "league_mode": "POOL_TEAMS",
            "pool_size": 5,
        },
        headers=organizer_auth["headers"],
    )
    assert bad_ps.status_code in (400, 422)


@pytest.mark.asyncio
async def test_three_pool_lucky_draw_group_stage_and_crossover_knockout(client, organizer_auth):
    tag = uuid.uuid4().hex[:6]
    slug = f"pool-league-{tag}"

    # 1. Create POOL_TEAMS league with pool_size=6 (18 players total)
    create_res = await client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"3-Pool Premier League {tag}",
            "slug": slug,
            "venue": "Premier Indoor Arena",
            "city": "Faridabad",
            "start_date": "2027-11-15",
            "end_date": "2027-11-17",
            "registration_deadline": "2027-11-10T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["premier@upi"],
            "format": "LEAGUE",
            "league_mode": "POOL_TEAMS",
            "pool_size": 6,
        },
        headers=organizer_auth["headers"],
    )
    assert create_res.status_code == 201, create_res.text
    t_body = create_res.json()
    assert t_body["format"] == "LEAGUE"
    assert t_body["league_mode"] == "POOL_TEAMS"
    assert t_body["pool_size"] == 6
    assert t_body["categories"] == []

    # 2. Populate Pools A (6 captains), B (6), C (6) = 18 players
    batch_players = []
    for pool in ("A", "B", "C"):
        for idx in range(1, 7):
            batch_players.append(
                {
                    "player_name": f"Pool{pool}-Player{idx}",
                    "pool": pool,
                    "phone": f"9{ord(pool)}{idx:08d}",
                    "city": "Faridabad",
                }
            )

    add_res = await client.post(
        f"/api/v1/admin/tournaments/{slug}/league/players",
        json={"players": batch_players},
        headers=organizer_auth["headers"],
    )
    assert add_res.status_code == 201, add_res.text
    league_data = add_res.json()["league"]
    assert league_data["pool_counts"] == {"A": 6, "B": 6, "C": 6, "unassigned_B": 6, "unassigned_C": 6}
    assert len(league_data["teams"]) == 6

    # Adding 7th player to Pool A exceeds pool_size=6 -> 400
    overflow_res = await client.post(
        f"/api/v1/admin/tournaments/{slug}/league/players",
        json={"player_name": "Extra Player", "pool": "A"},
        headers=organizer_auth["headers"],
    )
    assert overflow_res.status_code == 400

    # 3. Run Live Lucky Draw for all 6 Pool A captains (picking 1 Pool B + 1 Pool C each)
    for team in league_data["teams"]:
        pick_res = await client.post(
            f"/api/v1/admin/tournaments/{slug}/league/draft/draw-pick",
            json={"team_id": team["id"], "pool": "BOTH"},
            headers=organizer_auth["headers"],
        )
        assert pick_res.status_code == 200, pick_res.text
        assert pick_res.json()["drawn_b"]["pool"] == "B"
        assert pick_res.json()["drawn_c"]["pool"] == "C"

    after_draft = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/league", headers=organizer_auth["headers"])
    ).json()
    assert after_draft["pool_counts"]["unassigned_B"] == 0
    assert after_draft["pool_counts"]["unassigned_C"] == 0
    assert all(t["is_complete"] for t in after_draft["teams"])

    # 4. Randomize 6 teams into GROUP_1 (3) and GROUP_2 (3)
    grp_res = await client.post(
        f"/api/v1/admin/tournaments/{slug}/league/groups/randomize",
        headers=organizer_auth["headers"],
    )
    assert grp_res.status_code == 200, grp_res.text
    g1_teams = [t for t in grp_res.json()["teams"] if t["group_name"] == "GROUP_1"]
    g2_teams = [t for t in grp_res.json()["teams"] if t["group_name"] == "GROUP_2"]
    assert len(g1_teams) == 3
    assert len(g2_teams) == 3

    # 5. Generate round-robin Group Stage fixtures (3 matches per group = 6 total)
    fix_res = await client.post(
        f"/api/v1/admin/tournaments/{slug}/league/matches/generate-group",
        headers=organizer_auth["headers"],
    )
    assert fix_res.status_code == 200, fix_res.text
    matches = fix_res.json()["matches"]
    assert len([m for m in matches if m["stage"] == "GROUP_1"]) == 3
    assert len([m for m in matches if m["stage"] == "GROUP_2"]) == 3

    # 6. Score all group matches with deterministic sets so standings sort cleanly
    for m in matches:
        # Team A always wins 2-0 (21-15, 21-17)
        score_res = await client.patch(
            f"/api/v1/admin/tournaments/{slug}/league/matches/{m['id']}",
            json={"sets": [{"a": 21, "b": 15}, {"a": 21, "b": 17}], "court_number": "Court 1"},
            headers=organizer_auth["headers"],
        )
        assert score_res.status_code == 200, score_res.text

    post_group = (
        await client.get(f"/api/v1/admin/tournaments/{slug}/league", headers=organizer_auth["headers"])
    ).json()
    g1_stand = post_group["standings"]["GROUP_1"]
    g2_stand = post_group["standings"]["GROUP_2"]
    assert len(g1_stand) == 3 and len(g2_stand) == 3
    # Verify sorted descending by matches_won -> sets_won -> points_won
    for stand in (g1_stand, g2_stand):
        keys = [(r["matches_won"], r["sets_won"], r["points_won"]) for r in stand]
        assert keys == sorted(keys, reverse=True)

    # 7. Generate Crossover Semi-Finals (G1 #1 vs G2 #2, G1 #2 vs G2 #1) + Final
    ko_res = await client.post(
        f"/api/v1/admin/tournaments/{slug}/league/matches/generate-knockout",
        headers=organizer_auth["headers"],
    )
    assert ko_res.status_code == 200, ko_res.text
    ko_matches = ko_res.json()["matches"]
    sfs = [m for m in ko_matches if m["stage"] == "SEMI_FINAL"]
    finals = [m for m in ko_matches if m["stage"] == "FINAL"]
    assert len(sfs) == 2 and len(finals) == 1
    assert sfs[0]["team_a_id"] == g1_stand[0]["team_id"]
    assert sfs[0]["team_b_id"] == g2_stand[1]["team_id"]
    assert sfs[1]["team_a_id"] == g1_stand[1]["team_id"]
    assert sfs[1]["team_b_id"] == g2_stand[0]["team_id"]

    # Score SF1 & SF2 -> winners advance to Final
    for sf in sfs:
        sf_score = await client.patch(
            f"/api/v1/admin/tournaments/{slug}/league/matches/{sf['id']}",
            json={"sets": [{"a": 21, "b": 18}, {"a": 21, "b": 19}]},
            headers=organizer_auth["headers"],
        )
        assert sf_score.status_code == 200, sf_score.text

    final_check = (
        await client.get(f"/api/v1/tournaments/{slug}/league", headers=organizer_auth["headers"])
    ).json()
    final_m = [m for m in final_check["matches"] if m["stage"] == "FINAL"][0]
    assert final_m["team_a_id"] == sfs[0]["team_a_id"]
    assert final_m["team_b_id"] == sfs[1]["team_a_id"]

    # Score Final
    final_res = await client.patch(
        f"/api/v1/admin/tournaments/{slug}/league/matches/{final_m['id']}",
        json={"sets": [{"a": 21, "b": 16}, {"a": 18, "b": 21}, {"a": 21, "b": 14}]},
        headers=organizer_auth["headers"],
    )
    assert final_res.status_code == 200, final_res.text
    completed_final = [m for m in final_res.json()["matches"] if m["stage"] == "FINAL"][0]
    assert completed_final["status"] == "COMPLETED"
    assert completed_final["winner_team_id"] == final_m["team_a_id"]
    assert completed_final["score_text"] == "21-16, 18-21, 21-14"


@pytest.mark.asyncio
async def test_pool_size_8_subgroup_draw_and_public_read(client, organizer_auth):
    tag = uuid.uuid4().hex[:6]
    slug = f"pool8-{tag}"
    res = await client.post(
        "/api/v1/admin/tournaments",
        json={
            "title": f"Pool 8 League {tag}",
            "slug": slug,
            "venue": "Arena",
            "city": "Delhi",
            "start_date": "2027-12-01",
            "end_date": "2027-12-03",
            "registration_deadline": "2027-11-25T23:59:59Z",
            "age_cutoff_date": "2027-12-31",
            "upi_ids": ["pool8@upi"],
            "format": "LEAGUE",
            "league_mode": "POOL_TEAMS",
            "pool_size": 8,
        },
        headers=organizer_auth["headers"],
    )
    assert res.status_code == 201, res.text
    assert res.json()["pool_size"] == 8

    # Add sub_group="1" captain + sub_group="1" and "2" Pool B players -> draw matches sub_group="1"
    await client.post(
        f"/api/v1/admin/tournaments/{slug}/league/players",
        json={
            "players": [
                {"player_name": "Cap Sub1", "pool": "A", "sub_group": "1"},
                {"player_name": "B Sub1", "pool": "B", "sub_group": "1"},
                {"player_name": "B Sub2", "pool": "B", "sub_group": "2"},
            ]
        },
        headers=organizer_auth["headers"],
    )
    pub = await client.get(f"/api/v1/tournaments/{slug}/league")
    assert pub.status_code == 200
    team = pub.json()["teams"][0]
    pick = await client.post(
        f"/api/v1/admin/tournaments/{slug}/league/draft/draw-pick",
        json={"team_id": team["id"], "pool": "B"},
        headers=organizer_auth["headers"],
    )
    assert pick.status_code == 200
    assert pick.json()["drawn_b"]["player_name"] == "B Sub1"
