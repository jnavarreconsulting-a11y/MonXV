import logging
from itemadapter import ItemAdapter
from monxv.database.session import SessionLocal
from monxv.database.models import Player, PlayerContract, Team, Competition, PlayerPosition, ContractStatus
from monxv.processing.reconciler import RugbyReconciler
from datetime import datetime
import uuid

class PostgresPipeline:
    def open_spider(self, spider):
        self.logger = logging.getLogger(__name__)

    def process_item(self, item, spider):
        adapter = ItemAdapter(item)
        session = SessionLocal()
        reconciler = RugbyReconciler(session)
        
        try:
            # 1. Handle Player
            name = adapter.get("name")
            if not name:
                return item
                
            dob_str = adapter.get("dob")
            dob = None
            if dob_str:
                try:
                    # Basic cleaning: "Né le 26/01/1996 (28 ans)" -> "26/01/1996"
                    parts = dob_str.split()
                    for p in parts:
                        if "/" in p:
                            dob = datetime.strptime(p, "%d/%m/%Y").date()
                            break
                except Exception as e:
                    self.logger.warning(f"Could not parse DOB: {dob_str} - {e}")

            # Try to find player
            player = reconciler.find_player(name, dob.strftime("%Y-%m-%d") if dob else None)
            
            if not player:
                # Create new player
                first_name, last_name = self._split_name(name)
                # Create a more robust slug
                base_slug = name.lower().replace(" ", "-").replace("'", "-")
                unique_suffix = str(uuid.uuid4())[:8]
                slug = f"{base_slug}-{unique_suffix}"
                
                player = Player(
                    slug=slug,
                    first_name=first_name,
                    last_name=last_name,
                    date_of_birth=dob,
                    position=self._parse_position(adapter.get("position")),
                    height_cm=self._parse_int(adapter.get("height")),
                    weight_kg=self._parse_int(adapter.get("weight")),
                    created_at=datetime.now(),
                    updated_at=datetime.now(),
                )
                session.add(player)
                session.flush() # Get ID
                self.logger.info(f"Created new player: {name} ({slug})")
            else:
                # Update existing player stats if missing
                if not player.position:
                    player.position = self._parse_position(adapter.get("position"))
                if not player.height_cm:
                    player.height_cm = self._parse_int(adapter.get("height"))
                if not player.weight_kg:
                    player.weight_kg = self._parse_int(adapter.get("weight"))
                session.flush()

            # 2. Handle Career / Contracts
            career = adapter.get("career", [])
            for entry in career:
                self._handle_career_entry(session, reconciler, player, entry)

            session.commit()
        except Exception as e:
            session.rollback()
            self.logger.error(f"Error processing item {name}: {e}", exc_info=True)
        finally:
            session.close()
            
        return item

    def _split_name(self, name):
        if not name:
            return "", ""
        parts = name.split()
        if len(parts) > 1:
            return parts[0], " ".join(parts[1:])
        return "", name

    def _parse_position(self, pos_str):
        if not pos_str: return None
        # Simple mapping for now
        mapping = {
            "Demi de mêlée": PlayerPosition.scrum_half,
            "Demi d'ouverture": PlayerPosition.fly_half,
            "Troisième ligne": PlayerPosition.number_eight,
            "Pilier": PlayerPosition.loosehead_prop,
            "Talonneur": PlayerPosition.hooker,
            "Seconde ligne": PlayerPosition.lock,
            "Ailier": PlayerPosition.left_wing,
            "Centre": PlayerPosition.inside_centre,
            "Arrière": PlayerPosition.fullback,
            "2ème ligne": PlayerPosition.lock,
            "3ème ligne": PlayerPosition.blindside_flanker,
            "N°8": PlayerPosition.number_eight,
        }
        for k, v in mapping.items():
            if k.lower() in pos_str.lower():
                return v
        return None

    def _parse_int(self, val):
        if not val: return None
        if isinstance(val, int): return val
        try:
            return int("".join(filter(str.isdigit, str(val))))
        except:
            return None

    def _handle_career_entry(self, session, reconciler, player, entry):
        team_name = entry.get("club")
        if not team_name:
            return

        team = reconciler.find_team(team_name)
        if not team:
            # Create team with a safe 2-char country code
            safe_slug = team_name.lower().replace(" ", "-").replace("'", "-")[:50]
            team = Team(
                name=team_name,
                slug=safe_slug,
                country="FR",  # Default to France for rugby clubs; can be updated later
                created_at=datetime.now(),
                updated_at=datetime.now(),
            )
            session.add(team)
            session.flush()
            self.logger.info(f"Created team: {team_name}")

        # Parse season start date
        season_val = entry.get("season") # e.g. "2024-2025" or "2024"
        try:
            if "-" in str(season_val):
                start_year = int(str(season_val).split("-")[0])
            else:
                start_year = int(str(season_val))
            start_date = datetime(start_year, 8, 1).date()
        except:
            start_date = datetime.now().date()

        # Check existing contract using raw SQL with CAST() syntax (avoids SQLAlchemy colon-conflict)
        from sqlalchemy import text as sql_text
        existing_row = session.execute(
            sql_text("""
                SELECT id FROM player_contracts
                WHERE player_id = CAST(:pid AS UUID)
                  AND team_id = CAST(:tid AS UUID)
                  AND start_date = :sdate
                LIMIT 1
            """),
            {"pid": str(player.id), "tid": str(team.id), "sdate": start_date}
        ).fetchone()
        existing = existing_row is not None

        if not existing:
            contract = PlayerContract(
                player_id=player.id,
                team_id=team.id,
                start_date=start_date,
                status=ContractStatus.active,
                matches=self._parse_int(entry.get("matches")),
                tries=self._parse_int(entry.get("tries"))
            )
            session.add(contract)
            self.logger.debug(f"Added contract for {player.last_name} at {team_name} ({start_date})")
