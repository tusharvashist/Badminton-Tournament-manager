import itertools
import math
import random
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import APIRouter, Body, Depends, HTTPException, Request, status
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_organizer, get_owned_tournament
from app.core.database import get_db
from app.models.league import LeagueMatch, LeaguePoolPlayer, LeagueTeam
from app.models.organizer import Organizer
from app.models.tournament import Tournament
from app.schemas.league import (
    LeagueDraftPickRequest,
    LeagueGroupAssignRequest,
    LeagueMatchScoreUpdate,
    LeaguePoolPlayerCreate,
    LeaguePoolPlayersBatchCreate,
    LeagueSetScore,
)

router = APIRouter(tags=["League Pool Draft & Standings"])
_sys_rng = random.SystemRandom()


def _serialize_pool_player(p: LeaguePoolPlayer) -> Dict[str, Any]:
    return {
        "id": str(p.id),
        "tournament_id": str(p.tournament_id),
        "player_id": str(p.player_id) if p.player_id else None,
        "player_name": p.player_name,
        "phone": p.phone,
        "city": p.city,
        "pool": p.pool,
        "sub_group": p.sub_group,
        "assigned_team_id": str(p.assigned_team_id) if p.assigned_team_id else None,
        "created_at": p.created_at.isoformat() if p.created_at else None,
    }


def _compute_standings(
    teams: List[LeagueTeam],
    matches: List[LeagueMatch],
    player_by_id: Dict[uuid.UUID, LeaguePoolPlayer],
) -> Dict[str, List[Dict[str, Any]]]:
    stats_by_team: Dict[str, Dict[str, Any]] = {}
    for t in teams:
        tid = str(t.id)
        cap = player_by_id.get(t.captain_pool_player_id) if t.captain_pool_player_id else None
        pb = player_by_id.get(t.pool_b_player_id) if t.pool_b_player_id else None
        pc = player_by_id.get(t.pool_c_player_id) if t.pool_c_player_id else None
        stats_by_team[tid] = {
            "team_id": tid,
            "team_number": t.team_number,
            "team_name": t.team_name,
            "group_name": t.group_name,
            "captain_name": cap.player_name if cap else None,
            "pool_b_name": pb.player_name if pb else None,
            "pool_c_name": pc.player_name if pc else None,
            "matches_played": 0,
            "matches_won": 0,
            "matches_lost": 0,
            "sets_won": 0,
            "sets_lost": 0,
            "points_won": 0,
            "points_against": 0,
        }

    for m in matches:
        if m.stage not in ("GROUP_1", "GROUP_2") or m.status != "COMPLETED":
            continue
        if not m.team_a_id or not m.team_b_id:
            continue
        ta = stats_by_team.get(str(m.team_a_id))
        tb = stats_by_team.get(str(m.team_b_id))
        if not ta or not tb:
            continue

        ta["matches_played"] += 1
        tb["matches_played"] += 1
        ta["sets_won"] += int(m.team_a_sets_won or 0)
        ta["sets_lost"] += int(m.team_b_sets_won or 0)
        tb["sets_won"] += int(m.team_b_sets_won or 0)
        tb["sets_lost"] += int(m.team_a_sets_won or 0)
        ta["points_won"] += int(m.team_a_points_won or 0)
        ta["points_against"] += int(m.team_b_points_won or 0)
        tb["points_won"] += int(m.team_b_points_won or 0)
        tb["points_against"] += int(m.team_a_points_won or 0)

        if m.winner_team_id:
            if str(m.winner_team_id) == ta["team_id"]:
                ta["matches_won"] += 1
                tb["matches_lost"] += 1
            elif str(m.winner_team_id) == tb["team_id"]:
                tb["matches_won"] += 1
                ta["matches_lost"] += 1

    grouped: Dict[str, List[Dict[str, Any]]] = {"GROUP_1": [], "GROUP_2": []}
    for row in stats_by_team.values():
        if row["group_name"] in grouped:
            grouped[row["group_name"]].append(row)

    for gkey in ("GROUP_1", "GROUP_2"):
        grouped[gkey].sort(
            key=lambda r: (
                -r["matches_won"],
                -r["sets_won"],
                -r["points_won"],
                r["team_number"],
            )
        )
        for idx, row in enumerate(grouped[gkey], start=1):
            row["rank"] = idx

    return grouped


async def _build_league_snapshot(tournament: Tournament, db: AsyncSession) -> Dict[str, Any]:
    pool_res = await db.execute(
        select(LeaguePoolPlayer)
        .where(LeaguePoolPlayer.tournament_id == tournament.id)
        .order_by(LeaguePoolPlayer.created_at.asc(), LeaguePoolPlayer.player_name.asc())
    )
    pool_players = list(pool_res.scalars().all())
    player_by_id = {p.id: p for p in pool_players}

    teams_res = await db.execute(
        select(LeagueTeam)
        .where(LeagueTeam.tournament_id == tournament.id)
        .order_by(LeagueTeam.team_number.asc())
    )
    teams = list(teams_res.scalars().all())
    team_by_id = {t.id: t for t in teams}

    matches_res = await db.execute(
        select(LeagueMatch)
        .where(LeagueMatch.tournament_id == tournament.id)
        .order_by(LeagueMatch.match_number.asc(), LeagueMatch.round_number.asc())
    )
    matches = list(matches_res.scalars().all())

    pools: Dict[str, List[Dict[str, Any]]] = {"A": [], "B": [], "C": []}
    for p in pool_players:
        if p.pool in pools:
            pools[p.pool].append(_serialize_pool_player(p))

    serialized_teams = []
    for t in teams:
        cap = player_by_id.get(t.captain_pool_player_id) if t.captain_pool_player_id else None
        pb = player_by_id.get(t.pool_b_player_id) if t.pool_b_player_id else None
        pc = player_by_id.get(t.pool_c_player_id) if t.pool_c_player_id else None
        serialized_teams.append({
            "id": str(t.id),
            "tournament_id": str(t.tournament_id),
            "team_number": t.team_number,
            "team_name": t.team_name,
            "group_name": t.group_name,
            "captain": _serialize_pool_player(cap) if cap else None,
            "pool_b_player": _serialize_pool_player(pb) if pb else None,
            "pool_c_player": _serialize_pool_player(pc) if pc else None,
            "is_complete": bool(cap and pb and pc),
        })

    serialized_matches = []
    for m in matches:
        ta = team_by_id.get(m.team_a_id) if m.team_a_id else None
        tb = team_by_id.get(m.team_b_id) if m.team_b_id else None
        win_t = team_by_id.get(m.winner_team_id) if m.winner_team_id else None
        serialized_matches.append({
            "id": str(m.id),
            "tournament_id": str(m.tournament_id),
            "stage": m.stage,
            "round_number": m.round_number,
            "match_number": m.match_number,
            "team_a_id": str(m.team_a_id) if m.team_a_id else None,
            "team_b_id": str(m.team_b_id) if m.team_b_id else None,
            "team_a_name": ta.team_name if ta else ("Winner SF1" if m.stage == "FINAL" else "TBD"),
            "team_b_name": tb.team_name if tb else ("Winner SF2" if m.stage == "FINAL" else "TBD"),
            "sets_json": m.sets_json or [],
            "score_text": m.score_text or "",
            "team_a_sets_won": int(m.team_a_sets_won or 0),
            "team_b_sets_won": int(m.team_b_sets_won or 0),
            "team_a_points_won": int(m.team_a_points_won or 0),
            "team_b_points_won": int(m.team_b_points_won or 0),
            "winner_team_id": str(m.winner_team_id) if m.winner_team_id else None,
            "winner_team_name": win_t.team_name if win_t else None,
            "status": m.status,
            "court_number": m.court_number,
        })

    standings = _compute_standings(teams, matches, player_by_id)
    effective_pool_size = int(getattr(tournament, "pool_size", None) or 6)

    return {
        "tournament": {
            "id": str(tournament.id),
            "slug": tournament.slug,
            "title": tournament.title,
            "format": getattr(tournament, "format", None) or "LEAGUE",
            "league_mode": getattr(tournament, "league_mode", None) or "POOL_TEAMS",
            "pool_size": effective_pool_size,
            "total_capacity": effective_pool_size * 3,
            "total_registered_players": len(pool_players),
            "status": tournament.status,
        },
        "pools": pools,
        "pool_counts": {
            "A": len(pools["A"]),
            "B": len(pools["B"]),
            "C": len(pools["C"]),
            "unassigned_B": sum(1 for p in pools["B"] if not p["assigned_team_id"]),
            "unassigned_C": sum(1 for p in pools["C"] if not p["assigned_team_id"]),
        },
        "teams": serialized_teams,
        "standings": standings,
        "matches": serialized_matches,
    }


@router.get("/admin/tournaments/{slug}/league")
async def get_admin_league_overview(
    slug: str,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    return await _build_league_snapshot(tournament, db)


@router.get("/tournaments/{slug}/league")
async def get_public_league_overview(
    slug: str,
    db: AsyncSession = Depends(get_db),
):
    tournament = (
        await db.execute(select(Tournament).where(Tournament.slug == slug))
    ).scalar_one_or_none()
    if not tournament:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tournament not found.")
    return await _build_league_snapshot(tournament, db)


@router.post("/admin/tournaments/{slug}/league/players", status_code=status.HTTP_201_CREATED)
async def add_league_pool_players(
    slug: str,
    payload: Dict[str, Any] = Body(...),
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    """Add 1 or multiple players to Pools A, B, or C, enforcing max pool_size per pool and 3 * pool_size total."""
    if isinstance(payload.get("players"), list):
        items = LeaguePoolPlayersBatchCreate.model_validate(payload).players
    else:
        items = [LeaguePoolPlayerCreate.model_validate(payload)]

    pool_size = int(getattr(tournament, "pool_size", None) or 6)
    total_cap = pool_size * 3

    existing_res = await db.execute(
        select(LeaguePoolPlayer).where(LeaguePoolPlayer.tournament_id == tournament.id)
    )
    existing_players = list(existing_res.scalars().all())
    counts_by_pool = {"A": 0, "B": 0, "C": 0}
    for ep in existing_players:
        if ep.pool in counts_by_pool:
            counts_by_pool[ep.pool] += 1

    total_existing = len(existing_players)
    if total_existing + len(items) > total_cap:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Adding {len(items)} player(s) would exceed total league capacity of {total_cap} players.",
        )

    teams_res = await db.execute(
        select(LeagueTeam).where(LeagueTeam.tournament_id == tournament.id)
    )
    next_team_num = len(teams_res.scalars().all()) + 1

    created_players: List[LeaguePoolPlayer] = []
    now_utc = datetime.now(timezone.utc)

    for item in items:
        if counts_by_pool[item.pool] >= pool_size:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Pool {item.pool} is full (maximum {pool_size} players per pool).",
            )
        counts_by_pool[item.pool] += 1

        new_player = LeaguePoolPlayer(
            id=uuid.uuid4(),
            tournament_id=tournament.id,
            player_id=item.player_id,
            player_name=item.player_name.strip(),
            phone=item.phone.strip() if item.phone else None,
            city=item.city.strip() if item.city else None,
            pool=item.pool,
            sub_group=item.sub_group,
            assigned_team_id=None,
            created_at=now_utc,
        )
        db.add(new_player)

        if item.pool == "A":
            await db.flush()
            new_team = LeagueTeam(
                id=uuid.uuid4(),
                tournament_id=tournament.id,
                team_number=next_team_num,
                team_name=f"Team {new_player.player_name}",
                captain_pool_player_id=new_player.id,
                pool_b_player_id=None,
                pool_c_player_id=None,
                group_name=None,
                created_at=now_utc,
            )
            next_team_num += 1
            db.add(new_team)
            await db.flush()
            new_player.assigned_team_id = new_team.id

        created_players.append(new_player)

    await db.commit()
    snapshot = await _build_league_snapshot(tournament, db)
    return {
        "added_count": len(created_players),
        "added_players": [_serialize_pool_player(p) for p in created_players],
        "league": snapshot,
    }


@router.delete("/admin/tournaments/{slug}/league/players/{pool_player_id}")
async def remove_league_pool_player(
    slug: str,
    pool_player_id: uuid.UUID,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    target = (
        await db.execute(
            select(LeaguePoolPlayer).where(
                LeaguePoolPlayer.id == pool_player_id,
                LeaguePoolPlayer.tournament_id == tournament.id,
            )
        )
    ).scalar_one_or_none()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pool player not found.")

    if target.assigned_team_id:
        team = (
            await db.execute(select(LeagueTeam).where(LeagueTeam.id == target.assigned_team_id))
        ).scalar_one_or_none()
        if team:
            if target.pool == "A":
                # Unassign any Pool B/C partners before removing captain's team
                others = (
                    await db.execute(
                        select(LeaguePoolPlayer).where(LeaguePoolPlayer.assigned_team_id == team.id)
                    )
                ).scalars().all()
                for op in others:
                    op.assigned_team_id = None
                await db.delete(team)
            elif target.pool == "B":
                team.pool_b_player_id = None
            elif target.pool == "C":
                team.pool_c_player_id = None

    await db.delete(target)
    await db.commit()
    return await _build_league_snapshot(tournament, db)


@router.post("/admin/tournaments/{slug}/league/draft/draw-pick")
async def draw_pool_pick_for_captain(
    slug: str,
    payload: LeagueDraftPickRequest,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    """
    Live Lucky Draw: randomly draw an unassigned Pool B and/or Pool C player
    for a Pool A captain's team.
    """
    team: Optional[LeagueTeam] = None
    if payload.team_id:
        team = (
            await db.execute(
                select(LeagueTeam).where(
                    LeagueTeam.id == payload.team_id,
                    LeagueTeam.tournament_id == tournament.id,
                )
            )
        ).scalar_one_or_none()
    elif payload.captain_id:
        team = (
            await db.execute(
                select(LeagueTeam).where(
                    LeagueTeam.captain_pool_player_id == payload.captain_id,
                    LeagueTeam.tournament_id == tournament.id,
                )
            )
        ).scalar_one_or_none()

    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Captain team not found. Add a Pool A captain first.",
        )

    captain = (
        await db.execute(
            select(LeaguePoolPlayer).where(LeaguePoolPlayer.id == team.captain_pool_player_id)
        )
    ).scalar_one_or_none()

    pools_to_draw = ["B", "C"] if payload.pool == "BOTH" else [payload.pool]
    drawn: Dict[str, Optional[Dict[str, Any]]] = {"B": None, "C": None}

    for target_pool in pools_to_draw:
        if target_pool == "B" and team.pool_b_player_id is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{team.team_name} already has a Pool B player assigned.",
            )
        if target_pool == "C" and team.pool_c_player_id is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"{team.team_name} already has a Pool C player assigned.",
            )

        candidates = list(
            (
                await db.execute(
                    select(LeaguePoolPlayer).where(
                        LeaguePoolPlayer.tournament_id == tournament.id,
                        LeaguePoolPlayer.pool == target_pool,
                        LeaguePoolPlayer.assigned_team_id.is_(None),
                    )
                )
            )
            .scalars()
            .all()
        )
        if not candidates:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"No unassigned players left in Pool {target_pool}.",
            )

        if captain and captain.sub_group:
            matching_sub = [c for c in candidates if c.sub_group == captain.sub_group]
            if matching_sub:
                candidates = matching_sub

        picked = _sys_rng.choice(candidates)
        picked.assigned_team_id = team.id
        if target_pool == "B":
            team.pool_b_player_id = picked.id
        else:
            team.pool_c_player_id = picked.id
        drawn[target_pool] = _serialize_pool_player(picked)

    await db.commit()
    snapshot = await _build_league_snapshot(tournament, db)
    return {
        "team_id": str(team.id),
        "drawn_b": drawn["B"],
        "drawn_c": drawn["C"],
        "league": snapshot,
    }


@router.post("/admin/tournaments/{slug}/league/groups/randomize")
async def randomize_league_groups(
    slug: str,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    """Randomly split all formed LeagueTeams into GROUP_1 and GROUP_2."""
    teams = list(
        (
            await db.execute(
                select(LeagueTeam)
                .where(LeagueTeam.tournament_id == tournament.id)
                .order_by(LeagueTeam.team_number.asc())
            )
        )
        .scalars()
        .all()
    )
    if len(teams) < 4:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least 4 teams are required to split into Group 1 and Group 2.",
        )

    shuffled = list(teams)
    _sys_rng.shuffle(shuffled)
    half = math.ceil(len(shuffled) / 2)
    for idx, t in enumerate(shuffled):
        t.group_name = "GROUP_1" if idx < half else "GROUP_2"

    await db.commit()
    return await _build_league_snapshot(tournament, db)


@router.post("/admin/tournaments/{slug}/league/groups/assign")
async def assign_team_to_group(
    slug: str,
    payload: LeagueGroupAssignRequest,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    """Assign a single team to GROUP_1 or GROUP_2 (randomly balancing if group_name is omitted)."""
    teams = list(
        (
            await db.execute(
                select(LeagueTeam).where(LeagueTeam.tournament_id == tournament.id)
            )
        )
        .scalars()
        .all()
    )
    target = next((t for t in teams if t.id == payload.team_id), None)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found.")

    if payload.group_name:
        target.group_name = payload.group_name
    else:
        max_per_group = math.ceil(len(teams) / 2)
        g1_cnt = sum(1 for t in teams if t.group_name == "GROUP_1" and t.id != target.id)
        g2_cnt = sum(1 for t in teams if t.group_name == "GROUP_2" and t.id != target.id)
        choices = []
        if g1_cnt < max_per_group:
            choices.append("GROUP_1")
        if g2_cnt < max_per_group:
            choices.append("GROUP_2")
        target.group_name = _sys_rng.choice(choices or ["GROUP_1", "GROUP_2"])

    await db.commit()
    return await _build_league_snapshot(tournament, db)


@router.post("/admin/tournaments/{slug}/league/matches/generate-group")
async def generate_group_stage_matches(
    slug: str,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    """Generate round-robin group stage fixtures for GROUP_1 and GROUP_2."""
    teams = list(
        (
            await db.execute(
                select(LeagueTeam)
                .where(LeagueTeam.tournament_id == tournament.id)
                .order_by(LeagueTeam.team_number.asc())
            )
        )
        .scalars()
        .all()
    )
    g1 = [t for t in teams if t.group_name == "GROUP_1"]
    g2 = [t for t in teams if t.group_name == "GROUP_2"]
    if len(g1) < 2 or len(g2) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both Group 1 and Group 2 must have at least 2 teams before generating fixtures.",
        )

    await db.execute(
        delete(LeagueMatch).where(
            LeagueMatch.tournament_id == tournament.id,
            LeagueMatch.stage.in_(["GROUP_1", "GROUP_2"]),
        )
    )

    now_utc = datetime.now(timezone.utc)
    match_num = 1
    for stage_key, grp_teams in (("GROUP_1", g1), ("GROUP_2", g2)):
        for round_idx, (ta, tb) in enumerate(itertools.combinations(grp_teams, 2), start=1):
            db.add(
                LeagueMatch(
                    id=uuid.uuid4(),
                    tournament_id=tournament.id,
                    stage=stage_key,
                    round_number=round_idx,
                    match_number=match_num,
                    team_a_id=ta.id,
                    team_b_id=tb.id,
                    sets_json=[],
                    score_text="",
                    team_a_sets_won=0,
                    team_b_sets_won=0,
                    team_a_points_won=0,
                    team_b_points_won=0,
                    winner_team_id=None,
                    status="SCHEDULED",
                    created_at=now_utc,
                )
            )
            match_num += 1

    await db.commit()
    return await _build_league_snapshot(tournament, db)


def _parse_sets_from_text(score_text: str) -> List[Dict[str, int]]:
    parsed: List[Dict[str, int]] = []
    for part in score_text.split(","):
        m = re.match(r"^\s*(\d+)\s*[-:]\s*(\d+)\s*$", part)
        if m:
            parsed.append({"a": int(m.group(1)), "b": int(m.group(2))})
    return parsed


@router.patch("/admin/tournaments/{slug}/league/matches/{match_id}")
async def update_league_match_score(
    slug: str,
    match_id: uuid.UUID,
    payload: LeagueMatchScoreUpdate,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    """Record set scores for a league match and recompute standings / advance SF winners to Final."""
    match = (
        await db.execute(
            select(LeagueMatch).where(
                LeagueMatch.id == match_id,
                LeagueMatch.tournament_id == tournament.id,
            )
        )
    ).scalar_one_or_none()
    if not match:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="League match not found.")

    if payload.court_number is not None:
        match.court_number = payload.court_number.strip() or None

    sets_list: List[Dict[str, int]] = []
    if payload.sets is not None and len(payload.sets) > 0:
        sets_list = [{"a": s.a, "b": s.b} for s in payload.sets]
    elif payload.score_text:
        sets_list = _parse_sets_from_text(payload.score_text)

    if not sets_list:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide at least one set score (e.g., 21-18, 21-15).",
        )

    a_sets = sum(1 for s in sets_list if s["a"] > s["b"])
    b_sets = sum(1 for s in sets_list if s["b"] > s["a"])
    a_pts = sum(s["a"] for s in sets_list)
    b_pts = sum(s["b"] for s in sets_list)

    winner_id: Optional[uuid.UUID] = None
    if a_sets > b_sets:
        winner_id = match.team_a_id
    elif b_sets > a_sets:
        winner_id = match.team_b_id
    elif a_pts > b_pts:
        winner_id = match.team_a_id
    elif b_pts > a_pts:
        winner_id = match.team_b_id
    elif payload.winner_team_id in (match.team_a_id, match.team_b_id):
        winner_id = payload.winner_team_id

    if not winner_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot determine match winner from tied set/point totals.",
        )

    match.sets_json = sets_list
    match.score_text = ", ".join(f"{s['a']}-{s['b']}" for s in sets_list)
    match.team_a_sets_won = a_sets
    match.team_b_sets_won = b_sets
    match.team_a_points_won = a_pts
    match.team_b_points_won = b_pts
    match.winner_team_id = winner_id
    match.status = "COMPLETED"

    # Auto-advance Semi-Final winner into Final slot
    if match.stage == "SEMI_FINAL":
        final_match = (
            await db.execute(
                select(LeagueMatch).where(
                    LeagueMatch.tournament_id == tournament.id,
                    LeagueMatch.stage == "FINAL",
                )
            )
        ).scalar_one_or_none()
        if final_match:
            if match.round_number == 1:
                final_match.team_a_id = winner_id
            else:
                final_match.team_b_id = winner_id

    await db.commit()
    return await _build_league_snapshot(tournament, db)


@router.post("/admin/tournaments/{slug}/league/matches/generate-knockout")
async def generate_league_crossover_knockout(
    slug: str,
    tournament: Tournament = Depends(get_owned_tournament),
    db: AsyncSession = Depends(get_db),
):
    """
    Generate Crossover Semi-Finals (Group 1 #1 vs Group 2 #2, Group 1 #2 vs Group 2 #1)
    and the Final placeholder based on live standings (matches_won -> sets_won -> points_won).
    """
    teams = list(
        (
            await db.execute(
                select(LeagueTeam)
                .where(LeagueTeam.tournament_id == tournament.id)
                .order_by(LeagueTeam.team_number.asc())
            )
        )
        .scalars()
        .all()
    )
    matches = list(
        (
            await db.execute(
                select(LeagueMatch).where(LeagueMatch.tournament_id == tournament.id)
            )
        )
        .scalars()
        .all()
    )
    pool_players = list(
        (
            await db.execute(
                select(LeaguePoolPlayer).where(LeaguePoolPlayer.tournament_id == tournament.id)
            )
        )
        .scalars()
        .all()
    )
    standings = _compute_standings(teams, matches, {p.id: p for p in pool_players})
    g1 = standings["GROUP_1"]
    g2 = standings["GROUP_2"]
    if len(g1) < 2 or len(g2) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Both Group 1 and Group 2 need at least 2 teams for Crossover Semi-Finals.",
        )

    await db.execute(
        delete(LeagueMatch).where(
            LeagueMatch.tournament_id == tournament.id,
            LeagueMatch.stage.in_(["SEMI_FINAL", "FINAL"]),
        )
    )

    max_group_num = max(
        (m.match_number for m in matches if m.stage in ("GROUP_1", "GROUP_2")),
        default=0,
    )
    now_utc = datetime.now(timezone.utc)

    sf1 = LeagueMatch(
        id=uuid.uuid4(),
        tournament_id=tournament.id,
        stage="SEMI_FINAL",
        round_number=1,
        match_number=max_group_num + 1,
        team_a_id=uuid.UUID(g1[0]["team_id"]),
        team_b_id=uuid.UUID(g2[1]["team_id"]),
        sets_json=[],
        score_text="",
        status="SCHEDULED",
        created_at=now_utc,
    )
    sf2 = LeagueMatch(
        id=uuid.uuid4(),
        tournament_id=tournament.id,
        stage="SEMI_FINAL",
        round_number=2,
        match_number=max_group_num + 2,
        team_a_id=uuid.UUID(g1[1]["team_id"]),
        team_b_id=uuid.UUID(g2[0]["team_id"]),
        sets_json=[],
        score_text="",
        status="SCHEDULED",
        created_at=now_utc,
    )
    final_match = LeagueMatch(
        id=uuid.uuid4(),
        tournament_id=tournament.id,
        stage="FINAL",
        round_number=3,
        match_number=max_group_num + 3,
        team_a_id=None,
        team_b_id=None,
        sets_json=[],
        score_text="",
        status="SCHEDULED",
        created_at=now_utc,
    )

    db.add(sf1)
    db.add(sf2)
    db.add(final_match)
    await db.commit()
    return await _build_league_snapshot(tournament, db)
