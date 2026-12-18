import json
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.infrastructure import Infrastructure, GraphNode, GraphEdge
from app.schemas.graph import InfrastructureCreate, InfrastructureUpdate, InfrastructureOut, NodeBase, EdgeBase, GraphImport
from app.models.auth import User
from app.api.auth_dependencies import get_current_user, get_current_user_optional
from app.api.routes_auth import _require_csrf

router = APIRouter(prefix="/api/graphs", tags=["graphs"])


def _to_out(infra: Infrastructure) -> InfrastructureOut:
    return InfrastructureOut(
        id=infra.id, name=infra.name, description=infra.description or "",
        nodes=[NodeBase(node_key=n.node_key,name=n.name,type=n.type,status=n.status,criticality=n.criticality,x=n.x,y=n.y,metadata=json.loads(n.metadata_json or "{}")) for n in infra.nodes],
        edges=[EdgeBase(edge_key=e.edge_key,source_key=e.source_key,target_key=e.target_key,dependency_type=e.dependency_type,critical=bool(e.critical)) for e in infra.edges],
    )


def _replace_graph(db: Session, infra: Infrastructure, payload):
    db.query(GraphNode).filter(GraphNode.infrastructure_id==infra.id).delete()
    db.query(GraphEdge).filter(GraphEdge.infrastructure_id==infra.id).delete()
    for n in payload.nodes:
        db.add(GraphNode(infrastructure_id=infra.id,node_key=n.node_key,name=n.name,type=n.type,status=n.status,criticality=n.criticality,x=n.x,y=n.y,metadata_json=json.dumps(n.metadata)))
    for e in payload.edges:
        db.add(GraphEdge(infrastructure_id=infra.id,edge_key=e.edge_key,source_key=e.source_key,target_key=e.target_key,dependency_type=e.dependency_type,critical=e.critical))
    db.commit(); db.refresh(infra)
    return infra


@router.get("", response_model=list[InfrastructureOut])
def list_graphs(user: User | None = Depends(get_current_user_optional), db: Session = Depends(get_db)):
    query = db.query(Infrastructure).filter(Infrastructure.owner_user_id.is_(None))
    if user:
        from sqlalchemy import or_
        query = db.query(Infrastructure).filter(or_(Infrastructure.owner_user_id.is_(None), Infrastructure.owner_user_id == user.id))
    return [_to_out(i) for i in query.order_by(Infrastructure.id.desc()).all()]


@router.post("", response_model=InfrastructureOut)
def create_graph(payload: InfrastructureCreate, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_csrf(request, db, user)
    infra = Infrastructure(name=payload.name, description=payload.description, owner_user_id=user.id)
    db.add(infra); db.commit(); db.refresh(infra)
    _replace_graph(db, infra, payload)
    return _to_out(infra)


@router.get("/{graph_id}", response_model=InfrastructureOut)
def get_graph(graph_id: int, user: User | None = Depends(get_current_user_optional), db: Session = Depends(get_db)):
    infra = db.query(Infrastructure).filter(Infrastructure.id==graph_id).first()
    if not infra: raise HTTPException(404, "Graph not found")
    if infra.owner_user_id is not None and (not user or infra.owner_user_id != user.id):
        raise HTTPException(404, "Graph not found")
    return _to_out(infra)


@router.put("/{graph_id}", response_model=InfrastructureOut)
def update_graph(graph_id: int, payload: InfrastructureUpdate, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_csrf(request, db, user)
    infra = db.query(Infrastructure).filter(Infrastructure.id==graph_id).first()
    if not infra: raise HTTPException(404, "Graph not found")
    if infra.owner_user_id is not None and infra.owner_user_id != user.id:
        raise HTTPException(404, "Graph not found")
    if infra.owner_user_id is None:
        raise HTTPException(status_code=403, detail="Public demo graphs are read-only")
    infra.name = payload.name; infra.description = payload.description
    db.commit()
    _replace_graph(db, infra, payload)
    return _to_out(infra)


@router.delete("/{graph_id}")
def delete_graph(graph_id: int, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_csrf(request, db, user)
    infra = db.query(Infrastructure).filter(Infrastructure.id==graph_id).first()
    if not infra: raise HTTPException(404, "Graph not found")
    if infra.owner_user_id != user.id:
        raise HTTPException(404, "Graph not found")
    db.delete(infra); db.commit()
    return {"ok": True}


@router.get("/{graph_id}/export")
def export_graph(graph_id: int, user: User | None = Depends(get_current_user_optional), db: Session = Depends(get_db)):
    infra = db.query(Infrastructure).filter(Infrastructure.id==graph_id).first()
    if not infra: raise HTTPException(404, "Graph not found")
    if infra.owner_user_id is not None and (not user or infra.owner_user_id != user.id):
        raise HTTPException(404, "Graph not found")
    return _to_out(infra).model_dump()


@router.post("/import", response_model=InfrastructureOut)
def import_graph(payload: GraphImport, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_csrf(request, db, user)
    infra = Infrastructure(name=payload.name, description=payload.description, owner_user_id=user.id)
    db.add(infra); db.commit(); db.refresh(infra)
    _replace_graph(db, infra, InfrastructureCreate(**payload.model_dump()))
    return _to_out(infra)
