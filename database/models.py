from sqlalchemy import Column, String, Integer, SmallInteger, Date, DateTime, Boolean, ForeignKey, Numeric, ARRAY, Enum as SQLEnum, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
import enum
import uuid
from datetime import datetime
from typing import List, Optional

class Base(DeclarativeBase):
    pass

# --- Enums ---

class PlayerPosition(enum.Enum):
    loosehead_prop = 'loosehead_prop'
    hooker = 'hooker'
    tighthead_prop = 'tighthead_prop'
    lock = 'lock'
    blindside_flanker = 'blindside_flanker'
    openside_flanker = 'openside_flanker'
    number_eight = 'number_eight'
    scrum_half = 'scrum_half'
    fly_half = 'fly_half'
    left_wing = 'left_wing'
    inside_centre = 'inside_centre'
    outside_centre = 'outside_centre'
    right_wing = 'right_wing'
    fullback = 'fullback'

class MatchStatus(enum.Enum):
    scheduled = 'scheduled'
    live = 'live'
    half_time = 'half_time'
    completed = 'completed'
    postponed = 'postponed'
    cancelled = 'cancelled'

class CompetitionType(enum.Enum):
    league = 'league'
    cup = 'cup'
    international = 'international'
    friendly = 'friendly'

class SeasonStatus(enum.Enum):
    upcoming = 'upcoming'
    in_progress = 'in_progress'
    completed = 'completed'

class ContractStatus(enum.Enum):
    active = 'active'
    loan = 'loan'
    ended = 'ended'

class EventType(enum.Enum):
    try_ = 'try'
    conversion = 'conversion'
    penalty = 'penalty'
    drop_goal = 'drop_goal'
    yellow_card = 'yellow_card'
    red_card = 'red_card'
    substitution = 'substitution'
    penalty_try = 'penalty_try'

# --- Models ---

class Competition(Base):
    __tablename__ = "competitions"
    
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String, nullable=False)
    short_name: Mapped[Optional[str]] = mapped_column(String)
    type: Mapped[CompetitionType] = mapped_column(SQLEnum(CompetitionType))
    country: Mapped[Optional[str]] = mapped_column(String(2))
    region: Mapped[Optional[str]] = mapped_column(String)
    governing_body: Mapped[Optional[str]] = mapped_column(String)
    logo_url: Mapped[Optional[str]] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), onupdate=text("now()"))

    seasons: Mapped[List["Season"]] = relationship(back_populates="competition")

class Season(Base):
    __tablename__ = "seasons"
    
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    competition_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("competitions.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String, nullable=False)
    start_date: Mapped[datetime] = mapped_column(Date, nullable=False)
    end_date: Mapped[Optional[datetime]] = mapped_column(Date)
    status: Mapped[SeasonStatus] = mapped_column(SQLEnum(SeasonStatus), default=SeasonStatus.upcoming)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), onupdate=text("now()"))

    competition: Mapped["Competition"] = relationship(back_populates="seasons")

class Team(Base):
    __tablename__ = "teams"
    
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String, nullable=False)
    short_name: Mapped[Optional[str]] = mapped_column(String)
    abbreviation: Mapped[Optional[str]] = mapped_column(String(3))
    country: Mapped[str] = mapped_column(String(2), nullable=False)
    city: Mapped[Optional[str]] = mapped_column(String)
    founded_year: Mapped[Optional[int]] = mapped_column(SmallInteger)
    logo_url: Mapped[Optional[str]] = mapped_column(String)
    primary_color: Mapped[Optional[str]] = mapped_column(String(7))
    secondary_color: Mapped[Optional[str]] = mapped_column(String(7))
    stadium_name: Mapped[Optional[str]] = mapped_column(String)
    stadium_capacity: Mapped[Optional[int]] = mapped_column(Integer)
    website: Mapped[Optional[str]] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), onupdate=text("now()"))

class Player(Base):
    __tablename__ = "players"
    
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    slug: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    first_name: Mapped[str] = mapped_column(String, nullable=False)
    last_name: Mapped[str] = mapped_column(String, nullable=False)
    date_of_birth: Mapped[Optional[datetime]] = mapped_column(Date)
    nationality: Mapped[Optional[str]] = mapped_column(String(2))
    position: Mapped[Optional[PlayerPosition]] = mapped_column(SQLEnum(PlayerPosition))
    height_cm: Mapped[Optional[int]] = mapped_column(SmallInteger)
    weight_kg: Mapped[Optional[int]] = mapped_column(SmallInteger)
    photo_url: Mapped[Optional[str]] = mapped_column(String)
    bio: Mapped[Optional[str]] = mapped_column(String)
    retired: Mapped[bool] = mapped_column(Boolean, default=False)
    retired_year: Mapped[Optional[int]] = mapped_column(SmallInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), onupdate=text("now()"))

    contracts: Mapped[List["PlayerContract"]] = relationship(back_populates="player")

class PlayerContract(Base):
    __tablename__ = "player_contracts"
    
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    player_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("players.id", ondelete="CASCADE"), nullable=False)
    team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"), nullable=False)
    jersey_number: Mapped[Optional[int]] = mapped_column(SmallInteger)
    position: Mapped[Optional[PlayerPosition]] = mapped_column(SQLEnum(PlayerPosition))
    start_date: Mapped[datetime] = mapped_column(Date, nullable=False)
    end_date: Mapped[Optional[datetime]] = mapped_column(Date)
    status: Mapped[ContractStatus] = mapped_column(SQLEnum(ContractStatus), default=ContractStatus.active)
    is_captain: Mapped[bool] = mapped_column(Boolean, default=False)
    matches: Mapped[int] = mapped_column(Integer, default=0)
    tries: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))

    player: Mapped["Player"] = relationship(back_populates="contracts")

class Match(Base):
    __tablename__ = "matches"
    
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    season_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("seasons.id", ondelete="CASCADE"), nullable=False)
    competition_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("competitions.id"), nullable=False)
    home_team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id"), nullable=False)
    away_team_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("teams.id"), nullable=False)
    home_score: Mapped[Optional[int]] = mapped_column(SmallInteger)
    away_score: Mapped[Optional[int]] = mapped_column(SmallInteger)
    status: Mapped[MatchStatus] = mapped_column(SQLEnum(MatchStatus), default=MatchStatus.scheduled)
    kickoff_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    minute: Mapped[Optional[int]] = mapped_column(SmallInteger)
    venue: Mapped[Optional[str]] = mapped_column(String)
    city: Mapped[Optional[str]] = mapped_column(String)
    round: Mapped[Optional[int]] = mapped_column(SmallInteger)
    round_label: Mapped[Optional[str]] = mapped_column(String)
    attendance: Mapped[Optional[int]] = mapped_column(Integer)
    broadcast: Mapped[Optional[List[str]]] = mapped_column(ARRAY(String))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=text("now()"), onupdate=text("now()"))
