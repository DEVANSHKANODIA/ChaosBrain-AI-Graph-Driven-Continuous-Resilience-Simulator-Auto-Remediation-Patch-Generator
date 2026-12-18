import json
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.simulation import SimulationRun
from app.models.auth import User
from app.api.auth_dependencies import get_current_user_optional

router = APIRouter(prefix="/api/history", tags=["history"])


@router.get("/runs")
def list_runs(user: User | None = Depends(get_current_user_optional), db: Session = Depends(get_db)):
    query = db.query(SimulationRun).filter(SimulationRun.owner_user_id.is_(None))
    if user:
        from sqlalchemy import or_
        query = db.query(SimulationRun).filter(or_(SimulationRun.owner_user_id.is_(None), SimulationRun.owner_user_id == user.id))
    runs = query.order_by(SimulationRun.id.desc()).limit(50).all()
    return [{
        "id": r.id, "infrastructure_id": r.infrastructure_id, "experiment_type": r.experiment_type,
        "target_node_key": r.target_node_key, "severity": r.severity, "resilience_score": r.resilience_score,
        "classification": r.classification, "created_at": r.created_at.isoformat()
    } for r in runs]


@router.get("/runs/{run_id}")
def get_run(run_id: int, user: User | None = Depends(get_current_user_optional), db: Session = Depends(get_db)):
    r = db.query(SimulationRun).filter(SimulationRun.id==run_id).first()
    if not r: raise HTTPException(404, "Run not found")
    if r.owner_user_id is not None and (not user or r.owner_user_id != user.id):
        raise HTTPException(404, "Run not found")
    return {
        "id": r.id, "infrastructure_id": r.infrastructure_id, "experiment_type": r.experiment_type,
        "target_node_key": r.target_node_key, "severity": r.severity, "resilience_score": r.resilience_score,
        "classification": r.classification, "created_at": r.created_at.isoformat(),
        "result": json.loads(r.result_json or "{}")
    }
