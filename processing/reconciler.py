from typing import Optional, List
from sqlalchemy.orm import Session
from sqlalchemy import or_
from monxv.database.models import Player, Team
from monxv.processing.fuzzy_matcher import RugbyFuzzyMatcher

class RugbyReconciler:
    def __init__(self, db: Session):
        self.db = db
        self.matcher = RugbyFuzzyMatcher(threshold=90)

    def find_player(self, name: str, dob: Optional[str] = None) -> Optional[Player]:
        """Finds a player in the DB using fuzzy matching."""
        # Optimization: Try exact match first on name (faster)
        first_name, last_name = self._split_name(name)
        exact = self.db.query(Player).filter(
            Player.first_name == first_name,
            Player.last_name == last_name
        ).first()
        if exact:
            return exact

        # Fallback to fuzzy matching but only on a subset if possible, 
        # for now let's just make it robust against NoneType
        players = self.db.query(Player).all()
        players_data = []
        for p in players:
            try:
                p_name = f"{p.first_name or ''} {p.last_name or ''}".strip()
                p_dob = None
                if p.date_of_birth:
                    try:
                        p_dob = p.date_of_birth.strftime("%Y-%m-%d")
                    except:
                        pass
                
                players_data.append({
                    "name": p_name,
                    "dob": p_dob,
                    "obj": p
                })
            except:
                continue
                
        match = self.matcher.match_player(name, dob, players_data)
        if match:
            return match['obj']
        return None

    def find_team(self, name: str) -> Optional[Team]:
        """Finds a team in the DB using fuzzy matching."""
        # Exact match first
        exact = self.db.query(Team).filter(Team.name == name).first()
        if exact:
            return exact
            
        teams = self.db.query(Team).all()
        team_names = [t.name for t in teams if t.name]
        match = self.matcher.find_best_match(name, team_names)
        
        if match:
            matched_name, score = match
            return self.db.query(Team).filter(Team.name == matched_name).first()
        return None

    def _split_name(self, name):
        if not name: return "", ""
        parts = name.split()
        if len(parts) > 1:
            return parts[0], " ".join(parts[1:])
        return "", name
