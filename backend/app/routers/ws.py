import json
from typing import Dict, Set
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(tags=["WebSockets"])


class ConnectionManager:
    def __init__(self) -> None:
        self.journey_rooms: Dict[str, Set[WebSocket]] = {}
        self.share_rooms: Dict[str, Set[WebSocket]] = {}

    async def connect_journey(self, journey_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self.journey_rooms.setdefault(journey_id, set()).add(ws)

    def disconnect_journey(self, journey_id: str, ws: WebSocket) -> None:
        room = self.journey_rooms.get(journey_id)
        if room and ws in room:
            room.remove(ws)

    async def broadcast_journey(self, journey_id: str, message: dict) -> None:
        room = list(self.journey_rooms.get(journey_id, []))
        for ws in room:
            try:
                await ws.send_text(json.dumps(message, default=str))
            except Exception:
                self.disconnect_journey(journey_id, ws)

    async def connect_share(self, token: str, ws: WebSocket) -> None:
        await ws.accept()
        self.share_rooms.setdefault(token, set()).add(ws)

    def disconnect_share(self, token: str, ws: WebSocket) -> None:
        room = self.share_rooms.get(token)
        if room and ws in room:
            room.remove(ws)

    async def broadcast_share(self, token: str, message: dict) -> None:
        room = list(self.share_rooms.get(token, []))
        for ws in room:
            try:
                await ws.send_text(json.dumps(message, default=str))
            except Exception:
                self.disconnect_share(token, ws)


ws_manager = ConnectionManager()


@router.websocket("/ws/tracking/{journey_id}")
async def tracking_ws(websocket: WebSocket, journey_id: str):
    await ws_manager.connect_journey(journey_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect_journey(journey_id, websocket)


@router.websocket("/ws/share/{share_token}")
async def share_ws(websocket: WebSocket, share_token: str):
    await ws_manager.connect_share(share_token, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect_share(share_token, websocket)
